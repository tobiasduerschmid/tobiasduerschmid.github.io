// Generated from analysis.ts by npm run build:architecture-studio.

// js/architecture-studio/assembly-validation.ts
var ID = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var ADDRESS = /^[A-Za-z][A-Za-z0-9_-]{0,39}\.[A-Za-z][A-Za-z0-9_-]{0,39}$/;
function isRow(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isId(value) {
  return typeof value === "string" && ID.test(value);
}
function records(value, path2, report, optional2 = false) {
  if (value === void 0 && optional2) return [];
  if (!Array.isArray(value)) {
    report(path2, "Enter a list.");
    return [];
  }
  const result = [];
  for (const [index, row2] of value.entries()) {
    const item = `${path2}[${index}]`;
    if (isRow(row2)) result.push({ row: row2, path: item });
    else report(item, "Enter an object.");
  }
  return result;
}
function named(rows2, report) {
  const result = /* @__PURE__ */ new Map();
  for (const entry of rows2) {
    const { row: row2, path: path2 } = entry;
    if (!isId(row2.id) || result.has(row2.id)) report(`${path2}.id`, "Enter a unique identifier in this scope.");
    else result.set(row2.id, entry);
  }
  return result;
}
function portEvents(ports, report) {
  const result = /* @__PURE__ */ new Map();
  for (const [id2, { row: row2, path: path2 }] of ports) {
    if (isId(row2.event)) result.set(id2, row2.event);
    else report(`${path2}.event`, "Enter a valid event type.");
  }
  return result;
}
function primitiveSignatures(model) {
  const signature = /* @__PURE__ */ new Map();
  const eventMap = (ports) => new Map((Array.isArray(ports) ? ports : []).filter(isRow).flatMap((port) => isId(port.id) && isId(port.event) ? [[port.id, port.event]] : []));
  for (const type of (Array.isArray(model.types) ? model.types : []).filter(isRow)) {
    if (isId(type.id)) signature.set(type.id, { input: eventMap(type.inputs), output: eventMap(type.outputs) });
  }
  return signature;
}
function readRoleNames(value, path2, report) {
  const roles = /* @__PURE__ */ new Set();
  if (!Array.isArray(value)) report(path2, "List the assembly host roles.");
  else value.forEach((role2, index) => {
    if (!isId(role2) || roles.has(role2)) report(`${path2}[${index}]`, "Enter a unique host role identifier.");
    else roles.add(role2);
  });
  return roles;
}
function readScope({ row: row2, path: path2 }, report) {
  const inputs = named(records(row2.inputs, `${path2}.inputs`, report), report);
  const outputs = named(records(row2.outputs, `${path2}.outputs`, report), report);
  for (const [id2, item] of outputs) {
    if (inputs.has(id2)) report(`${item.path}.id`, "Use distinct input and output names.");
  }
  return {
    hostRoles: readRoleNames(row2.hostRoles, `${path2}.hostRoles`, report),
    ports: { input: portEvents(inputs, report), output: portEvents(outputs, report) },
    inputs,
    outputs,
    instances: named(records(row2.instances, `${path2}.instances`, report), report),
    occurrences: named(records(row2.assemblies, `${path2}.assemblies`, report, true), report),
    connections: named(records(row2.connections, `${path2}.connections`, report), report)
  };
}
function checkHostBindings(occurrence, enclosing, desired, report) {
  const { hosts } = occurrence.row;
  const path2 = `${occurrence.path}.hosts`;
  if (!isRow(hosts)) {
    report(path2, "Map each declared role to a host in the enclosing scope.");
    return;
  }
  for (const role2 of desired) {
    const host = hosts[role2];
    if (!Object.hasOwn(hosts, role2) || typeof host !== "string" || !enclosing.has(host)) {
      report(`${path2}.${role2}`, "Choose a host in the enclosing scope for this role.");
    }
  }
  for (const role2 of Object.keys(hosts)) {
    if (!desired.has(role2)) report(`${path2}.${role2}`, "This assembly does not declare that host role.");
  }
}
function memberPorts(scope, scopes, types, report) {
  const result = /* @__PURE__ */ new Map();
  for (const [id2, { row: row2, path: path2 }] of scope.instances) {
    if (!isId(row2.type) || !types.has(row2.type)) report(`${path2}.type`, "Choose an existing component type.");
    else result.set(id2, types.get(row2.type));
    if (typeof row2.host !== "string" || !scope.hostRoles.has(row2.host)) report(`${path2}.host`, "Choose a host role in this scope.");
    if (typeof row2.queue !== "number" || !Number.isInteger(row2.queue) || row2.queue < 0 || row2.queue > 1e4) {
      report(`${path2}.queue`, "Enter a queue capacity from 0 to 10000.");
    }
  }
  for (const [id2, occurrence] of scope.occurrences) {
    if (scope.instances.has(id2)) report(`${occurrence.path}.id`, "An instance or occurrence already uses this identifier.");
    const definition = occurrence.row.definition;
    const nested = isId(definition) && scopes.get(definition);
    if (!nested) report(`${occurrence.path}.definition`, "Choose an existing assembly definition.");
    else {
      result.set(id2, nested.ports);
      checkHostBindings(occurrence, scope.hostRoles, nested.hostRoles, report);
    }
  }
  return result;
}
function endpointEvent(address, direction2, members, path2, report) {
  if (typeof address === "string" && ADDRESS.test(address)) {
    const [member, port] = address.split(".");
    const event = members.get(member)?.[direction2].get(port);
    if (event !== void 0) return event;
  }
  report(path2, `Choose a ${direction2} port in this scope.`);
  return void 0;
}
function checkBoundary(ports, direction2, members, report) {
  const field2 = direction2 === "input" ? "to" : "from";
  for (const { row: row2, path: path2 } of ports.values()) {
    const event = endpointEvent(row2[field2], direction2, members, `${path2}.${field2}`, report);
    if (event && isId(row2.event) && event !== row2.event) report(`${path2}.event`, "The boundary and bound port must carry the same event type.");
  }
}
function checkConnections(connections, members, report) {
  for (const { row: row2, path: path2 } of connections.values()) {
    const from = endpointEvent(row2.from, "output", members, `${path2}.from`, report);
    const to = endpointEvent(row2.to, "input", members, `${path2}.to`, report);
    if (from && to && from !== to) report(path2, "Both ports must carry the same event type.");
    if (row2.mode !== "queue" && row2.mode !== "call" && row2.mode !== "dispatch") report(`${path2}.mode`, "Choose queued, blocking call, or dispatch.");
    if (typeof row2.delayMs !== "number" || !Number.isFinite(row2.delayMs) || row2.delayMs < 0 || row2.delayMs > 1e12) {
      report(`${path2}.delayMs`, "Enter a finite delay in milliseconds from 0 to one trillion.");
    }
    if (row2.weight !== void 0 && (row2.mode !== "dispatch" || typeof row2.weight !== "number" || !Number.isFinite(row2.weight) || row2.weight <= 0 || row2.weight > 1e12)) {
      report(`${path2}.weight`, "Give a dispatch connection a positive finite weight of at most one trillion.");
    }
  }
}
function checkRecursion(scopes, report) {
  const complete = /* @__PURE__ */ new Set();
  const chain = /* @__PURE__ */ new Set();
  function visit(id2) {
    if (complete.has(id2)) return;
    chain.add(id2);
    for (const { row: row2, path: path2 } of scopes.get(id2).occurrences.values()) {
      const next = row2.definition;
      if (typeof next !== "string" || !scopes.has(next)) continue;
      if (chain.has(next)) report(`${path2}.definition`, "An assembly library cannot recursively contain itself.");
      else visit(next);
    }
    chain.delete(id2);
    complete.add(id2);
  }
  for (const id2 of scopes.keys()) visit(id2);
}
function checkAssemblySource(model) {
  const issues = [];
  const definitions = /* @__PURE__ */ new Map();
  const report = (path2, message) => {
    issues.push({ path: path2, message });
  };
  const declared = named(records(model.assemblyLibrary, "assemblyLibrary", report, true), report);
  const scopes = /* @__PURE__ */ new Map();
  if (declared.size > 96) report("assemblyLibrary", "Keep the library within 96 definitions.");
  if (issues.some((issue) => issue.path === "assemblyLibrary")) return { issues, definitions };
  for (const [id2, item] of declared) {
    const { row: row2, path: path2 } = item;
    if (row2.kind !== "component" && row2.kind !== "connector") report(`${path2}.kind`, "Choose a component or connector definition.");
    if (row2.label !== void 0 && typeof row2.label !== "string") report(`${path2}.label`, "Enter a text label.");
    scopes.set(id2, readScope(item, report));
    definitions.set(id2, { definition: row2, path: path2 });
  }
  checkRecursion(scopes, report);
  const types = primitiveSignatures(model);
  for (const scope of scopes.values()) {
    const members = memberPorts(scope, scopes, types, report);
    checkBoundary(scope.inputs, "input", members, report);
    checkBoundary(scope.outputs, "output", members, report);
    checkConnections(scope.connections, members, report);
  }
  const rootOccurrences = named(records(model.assemblies, "assemblies", report, true), report);
  const rootInstances = new Set((Array.isArray(model.instances) ? model.instances : []).filter(isRow).map((instance) => instance.id));
  const hosts = new Set((Array.isArray(model.hosts) ? model.hosts : []).filter(isRow).map((host) => host.id).filter(isId));
  for (const [id2, occurrence] of rootOccurrences) {
    if (rootInstances.has(id2)) report(`${occurrence.path}.id`, "A top-level instance already uses this identifier.");
    const definition = occurrence.row.definition;
    const scope = isId(definition) && scopes.get(definition);
    if (!scope) report(`${occurrence.path}.definition`, "Choose an existing assembly definition.");
    else checkHostBindings(occurrence, hosts, scope.hostRoles, report);
  }
  return { issues, definitions };
}

// js/architecture-studio/assembly.ts
var AssemblyModelError = class extends Error {
  issues;
  constructor(issues) {
    const [first] = issues;
    super(`${first.path}: ${first.message}`);
    this.name = "AssemblyModelError";
    this.issues = issues;
  }
};
var INSTANCE_LIMIT = 64;
var CONNECTION_LIMIT = 192;
var OCCURRENCE_LIMIT = INSTANCE_LIMIT + CONNECTION_LIMIT;
var IDENTIFIER_LENGTH = 40;
function fail(path2, message) {
  throw new AssemblyModelError([{ path: path2, message }]);
}
function pathHash(path2) {
  let hash = 2166136261;
  for (const character of path2) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16).padStart(8, "0");
}
function allocateMemberId(scope, local, allocated) {
  const parts = [...scope, local];
  const expanded = parts.join("--");
  const preferred = expanded.length <= IDENTIFIER_LENGTH ? expanded : `${expanded.slice(0, IDENTIFIER_LENGTH - 9)}-${pathHash(parts.join("/"))}`;
  let id2 = preferred;
  for (let suffix = 2; allocated.has(id2); suffix += 1) {
    const ending = `--${suffix}`;
    id2 = `${preferred.slice(0, IDENTIFIER_LENGTH - ending.length)}${ending}`;
  }
  allocated.add(id2);
  return id2;
}
function memberOrigin(origin, localId) {
  return { ...origin, localId, reference: [...origin.scope, localId].join("/") };
}
function boundAddress(address, direction2, members, path2) {
  if (typeof address !== "string") fail(path2, "Choose a member and a port in this scope.");
  const [member, port, extra] = address.split(".");
  if (!member || !port || extra !== void 0) fail(path2, "Choose a member and a port in this scope.");
  const instance = members.instances.get(member);
  if (instance !== void 0) return `${instance}.${port}`;
  const boundary = members.occurrences.get(member)?.[direction2].find((candidate) => candidate.id === port);
  if (!boundary) fail(path2, `Choose an ${direction2 === "inputs" ? "input" : "output"} exposed by an assembly or instance in this scope.`);
  return boundary.address;
}
function expandInstance(instance, roles, origin, state) {
  const { scope, path: path2 } = origin;
  if (state.instances.length >= INSTANCE_LIMIT) fail(path2, `The expanded design exceeds ${INSTANCE_LIMIT} component instances.`);
  const id2 = allocateMemberId(scope, instance.id, state.allocatedInstances);
  const host = roles.get(instance.host);
  const streamId = [...scope, instance.streamId ?? instance.id].join("/");
  const result = { ...instance, id: id2, host, streamId };
  state.instances.push(result);
  state.records.instances[id2] = memberOrigin(origin, instance.id);
  return id2;
}
function expandConnection(connection, members, origin, state) {
  const { scope, path: path2 } = origin;
  if (state.connections.length >= CONNECTION_LIMIT) fail(path2, `The expanded design exceeds ${CONNECTION_LIMIT} connections.`);
  const id2 = scope.length ? allocateMemberId(scope, connection.id, state.allocatedConnections) : connection.id;
  const from = boundAddress(connection.from, "outputs", members, `${path2}.from`);
  const to = boundAddress(connection.to, "inputs", members, `${path2}.to`);
  const weight = connection.weight ?? dispatchWeight(connection, from, state);
  state.connections.push({ ...connection, id: id2, from, to, ...weight !== void 0 && { weight } });
  state.records.connections[id2] = { ...memberOrigin(origin, connection.id), from: connection.from, to: connection.to };
}
function dispatchWeight(connection, from, state) {
  if (connection.mode !== "dispatch") return void 0;
  const [owner2, output] = from.split(".");
  const instance = state.instances.find((item) => item.id === owner2);
  const routes = instance && state.types.get(instance.type)?.routes;
  if (!Array.isArray(routes)) return void 0;
  const weight = routes.find((route2) => route2?.output === output)?.weights?.[connection.to];
  return typeof weight === "number" && weight > 0 && weight <= 1e12 ? weight : void 0;
}
function expandBoundary(definition, members) {
  const { path: path2 } = definition;
  const { inputs, outputs } = definition.definition;
  return {
    inputs: inputs.map(({ id: id2, event, to }, i) => ({
      id: id2,
      event,
      address: boundAddress(to, "inputs", members, `${path2}.inputs[${i}].to`),
      path: `${path2}.inputs[${i}]`
    })),
    outputs: outputs.map(({ id: id2, event, from }, i) => ({
      id: id2,
      event,
      address: boundAddress(from, "outputs", members, `${path2}.outputs[${i}].from`),
      path: `${path2}.outputs[${i}]`
    }))
  };
}
function expandOccurrence(occurrence, enclosing, origin, state) {
  const { scope, path: path2 } = origin;
  state.entered += 1;
  if (state.entered > OCCURRENCE_LIMIT) fail(path2, `The expanded design exceeds ${OCCURRENCE_LIMIT} assembly occurrences.`);
  const template2 = state.definitions.get(occurrence.definition);
  const { definition } = template2;
  const roles = new Map(definition.hostRoles.map((role2) => [role2, enclosing.get(occurrence.hosts[role2])]));
  const members = { instances: /* @__PURE__ */ new Map(), occurrences: /* @__PURE__ */ new Map() };
  for (const [index, instance] of definition.instances.entries()) {
    const id3 = expandInstance(instance, roles, { scope, path: `${template2.path}.instances[${index}]` }, state);
    members.instances.set(instance.id, id3);
  }
  for (const [index, child] of (definition.assemblies ?? []).entries()) {
    const childOrigin = { scope: [...scope, child.id], path: `${template2.path}.assemblies[${index}]` };
    members.occurrences.set(child.id, expandOccurrence(child, roles, childOrigin, state));
  }
  for (const [index, connection] of definition.connections.entries()) {
    expandConnection(connection, members, { scope, path: `${template2.path}.connections[${index}]` }, state);
  }
  const id2 = scope.join("/");
  const result = {
    ...origin,
    id: id2,
    definition: definition.id,
    kind: definition.kind,
    ...definition.label !== void 0 && { label: definition.label },
    hosts: Object.fromEntries(roles),
    ...expandBoundary(template2, members)
  };
  state.occurrences.push(result);
  state.records.occurrences[id2] = origin;
  return result;
}
function expandWorkload(workload, members, path2) {
  return {
    ...workload,
    target: boundAddress(workload.target, "inputs", members, `${path2}.target`),
    completion: boundAddress(workload.completion, "outputs", members, `${path2}.completion`),
    ...Array.isArray(workload.assertions) && {
      assertions: workload.assertions.map((assertion, index) => assertion && typeof assertion === "object" ? {
        ...assertion,
        output: boundAddress(assertion.output, "outputs", members, `${path2}.assertions[${index}].output`)
      } : assertion)
    },
    ...Array.isArray(workload.observations) && {
      observations: workload.observations.map((observation, index) => observation && typeof observation === "object" ? {
        ...observation,
        output: boundAddress(observation.output, "outputs", members, `${path2}.observations[${index}].output`)
      } : observation)
    }
  };
}
var emptySourceMap = () => ({
  instances: /* @__PURE__ */ Object.create(null),
  connections: /* @__PURE__ */ Object.create(null),
  occurrences: /* @__PURE__ */ Object.create(null)
});
function elaborateAssemblies(model) {
  const { assemblyLibrary, assemblies, ...remaining } = model;
  const sourceMap = emptySourceMap();
  for (const [index, instance] of (Array.isArray(model.instances) ? model.instances : []).entries()) {
    if (instance && typeof instance.id === "string") {
      sourceMap.instances[instance.id] = memberOrigin({ scope: [], path: `instances[${index}]` }, instance.id);
    }
  }
  for (const [index, connection] of (Array.isArray(model.connections) ? model.connections : []).entries()) {
    if (connection && typeof connection.id === "string") {
      sourceMap.connections[connection.id] = {
        ...memberOrigin({ scope: [], path: `connections[${index}]` }, connection.id),
        from: connection.from,
        to: connection.to
      };
    }
  }
  if (assemblyLibrary === void 0 && assemblies === void 0) return { model, occurrences: [], sourceMap };
  const { issues, definitions } = checkAssemblySource(model);
  if (issues.length) throw new AssemblyModelError(issues);
  if (!assemblies?.length) return { model: remaining, occurrences: [], sourceMap };
  const { instances, hosts, connections, workloads } = remaining;
  if (!Array.isArray(instances) || !Array.isArray(hosts) || !Array.isArray(connections) || !Array.isArray(workloads)) {
    fail("assemblies", "Provide the top-level instance, host, connection, and workload lists.");
  }
  const members = { instances: /* @__PURE__ */ new Map(), occurrences: /* @__PURE__ */ new Map() };
  for (const [index, instance] of instances.entries()) {
    if (!instance || typeof instance.id !== "string") fail(`instances[${index}]`, "Enter a component instance with an identifier.");
    members.instances.set(instance.id, instance.id);
  }
  const roles = new Map(hosts.filter((host) => host && typeof host.id === "string").map((host) => [host.id, host.id]));
  const state = {
    definitions,
    types: new Map(Array.isArray(remaining.types) ? remaining.types.filter((type) => type && typeof type.id === "string").map((type) => [type.id, type]) : []),
    records: sourceMap,
    instances: [...instances],
    connections: [],
    occurrences: [],
    allocatedInstances: new Set(members.instances.keys()),
    allocatedConnections: new Set(connections.filter((link) => link && typeof link.id === "string").map((link) => link.id)),
    entered: 0
  };
  for (const [index, occurrence] of assemblies.entries()) {
    const origin = { scope: [occurrence.id], path: `assemblies[${index}]` };
    members.occurrences.set(occurrence.id, expandOccurrence(occurrence, roles, origin, state));
  }
  for (const [index, connection] of connections.entries()) {
    if (!connection || typeof connection.id !== "string") fail(`connections[${index}]`, "Enter a connection with an identifier.");
    expandConnection(connection, members, { scope: [], path: `connections[${index}]` }, state);
  }
  const inputs = workloads.map((workload, index) => {
    if (!workload || typeof workload !== "object") fail(`workloads[${index}]`, "Enter a workload object.");
    return expandWorkload(workload, members, `workloads[${index}]`);
  });
  return {
    model: { ...remaining, instances: state.instances, connections: state.connections, workloads: inputs },
    occurrences: state.occurrences,
    sourceMap
  };
}

// js/architecture-studio/model.mjs
var VERSION = 1;
var MAX_TIME_MS = 1e12;
var MAX_FILE_LENGTH = 512 * 1024;
var ID2 = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var ADDRESS2 = /^[A-Za-z][A-Za-z0-9_-]{0,39}\.[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var MODES = ["queue", "call", "dispatch"];
var SCHEDULES = ["once", "periodic", "poisson"];
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isId2(value) {
  return typeof value === "string" && ID2.test(value);
}
function rows(list, path2, report, limit = 32) {
  if (!Array.isArray(list) || list.length > limit) {
    report(path2, `Enter a list with at most ${limit} items.`);
    return [];
  }
  const entries = [];
  for (const [index, row2] of list.entries()) {
    const itemPath = `${path2}[${index}]`;
    if (isRecord(row2)) entries.push([row2, itemPath]);
    else report(itemPath, "Enter an object.");
  }
  return entries;
}
function indexById(entries, report) {
  const indexed = /* @__PURE__ */ new Map();
  for (const [row2, path2] of entries) {
    if (!isId2(row2.id)) report(`${path2}.id`, "Use an identifier up to 40 characters that starts with a letter and contains only letters, digits, underscores, or hyphens.");
    else if (indexed.has(row2.id)) report(`${path2}.id`, `The identifier ${row2.id} is already in use here.`);
    else indexed.set(row2.id, row2);
  }
  return indexed;
}
function checkInteger(value, min, max, path2, report) {
  if (!Number.isInteger(value) || value < min || value > max) {
    report(path2, `Enter a whole number from ${min} to ${max}.`);
  }
}
function checkQuantity(value, path2, report, { positive = false, max = MAX_TIME_MS } = {}) {
  if (!Number.isFinite(value) || value < 0 || positive && value === 0 || value > max) {
    report(path2, `Enter a finite number ${positive ? "greater than zero" : "at least zero"} and at most ${max}.`);
  }
}
function checkPorts(list, path2, report) {
  const ports = rows(list, path2, report);
  for (const [port, portPath] of ports) {
    if (!isId2(port.event)) report(`${portPath}.event`, "Enter a valid event type identifier.");
  }
  return indexById(ports, report);
}
function checkHandler(handler, path2, definition, report) {
  const alternatives = rows(handler.outcomes, `${path2}.outcomes`, report, 24);
  let mass = 0;
  for (const [outcome, item] of alternatives) {
    checkQuantity(outcome.probability, `${item}.probability`, report, { max: 1 });
    checkQuantity(outcome.durationMs, `${item}.durationMs`, report);
    mass += typeof outcome.probability === "number" ? outcome.probability : 0;
    if (outcome.nextState !== void 0 && !definition.states.has(outcome.nextState)) {
      report(`${item}.nextState`, "Choose a declared component state.");
    }
    if (outcome.timers !== void 0) {
      for (const [timer, timerPath] of rows(outcome.timers, `${item}.timers`, report)) {
        if (!definition.inputs.has(timer.input)) report(`${timerPath}.input`, "Choose a local input port.");
        checkQuantity(timer.delayMs, `${timerPath}.delayMs`, report);
      }
    }
    if (!Array.isArray(outcome.emit) || outcome.emit.length > 32) {
      report(`${item}.emit`, "Enter a list of up to 32 output port identifiers.");
      continue;
    }
    for (const output of outcome.emit) {
      if (!definition.outputs.has(output)) report(`${item}.emit`, "Each emission must name an output port on this component type.");
    }
  }
  if (Math.abs(mass - 1) > 1e-9) report(`${path2}.outcomes`, "Alternative probabilities must sum to 1.");
}
function checkStates(type, path2, report) {
  const states = /* @__PURE__ */ new Set();
  if (type.states !== void 0 && (!Array.isArray(type.states) || type.states.length > 32)) {
    report(`${path2}.states`, "Enter up to 32 state identifiers.");
  } else {
    for (const state of type.states ?? []) {
      if (!isId2(state) || states.has(state)) report(`${path2}.states`, "Use unique state identifiers.");
      else states.add(state);
    }
  }
  if ((states.size || type.initialState !== void 0) && !states.has(type.initialState)) {
    report(`${path2}.initialState`, "Choose a declared initial state.");
  }
  return states;
}
function checkTypes(types, report) {
  indexById(types, report);
  const definitions = /* @__PURE__ */ new Map();
  for (const [type, path2] of types) {
    const inputs = checkPorts(type.inputs, `${path2}.inputs`, report);
    const outputs = checkPorts(type.outputs, `${path2}.outputs`, report);
    for (const id2 of inputs.keys()) {
      if (outputs.has(id2)) report(`${path2}.outputs`, `Use distinct identifiers for inputs and outputs. Both have ${id2}.`);
    }
    const states = checkStates(type, path2, report);
    const handlers = /* @__PURE__ */ new Set();
    const guards = /* @__PURE__ */ new Set();
    for (const [handler, item] of rows(type.handlers, `${path2}.handlers`, report)) {
      if (!inputs.has(handler.input)) report(`${item}.input`, "Choose an input port on this component type.");
      if (handler.state !== void 0 && !states.has(handler.state)) report(`${item}.state`, "Choose a declared guard state.");
      if (handler.requestClass !== void 0 && !isId2(handler.requestClass)) {
        report(`${item}.requestClass`, "Enter a valid request class identifier.");
      }
      const guard = JSON.stringify([handler.input, handler.state, handler.requestClass]);
      if (guards.has(guard)) report(`${item}.input`, "Use one handler for each input and guard. Put its alternatives in that handler.");
      guards.add(guard);
      checkHandler(handler, item, { inputs, outputs, states }, report);
      handlers.add(handler.input);
    }
    definitions.set(type.id, { inputs, outputs, handlers });
  }
  return definitions;
}
function checkHosts(hosts, report) {
  for (const [host, path2] of hosts) {
    checkInteger(host.slots, 1, 64, `${path2}.slots`, report);
    if (host.mttfMs !== null || host.mttrMs !== null) {
      checkQuantity(host.mttfMs, `${path2}.mttfMs`, report, { positive: true });
      checkQuantity(host.mttrMs, `${path2}.mttrMs`, report, { positive: true });
    }
    for (const field2 of ["idleW", "activeW", "downW"]) {
      checkQuantity(host[field2], `${path2}.${field2}`, report, { max: 1e9 });
    }
  }
  return indexById(hosts, report);
}
function indexPorts(instances, types, hosts, report) {
  indexById(instances, report);
  const inputs = /* @__PURE__ */ new Map();
  const outputs = /* @__PURE__ */ new Map();
  const streams = /* @__PURE__ */ new Set();
  for (const [instance, path2] of instances) {
    const definition = types.get(instance.type);
    if (!definition) report(`${path2}.type`, "Choose an existing component type.");
    if (!hosts.has(instance.host)) report(`${path2}.host`, "Choose an existing host.");
    checkInteger(instance.queue, 0, 1e4, `${path2}.queue`, report);
    const stream = instance.streamId ?? instance.id;
    if (instance.streamId !== void 0 && (typeof stream !== "string" || !stream || stream.length > 512)) {
      report(`${path2}.streamId`, "Use a stable routing or behavior stream identity up to 512 characters.");
    } else if (streams.has(stream)) {
      report(`${path2}.streamId`, "Each instance must have a distinct behavior stream identity.");
    }
    streams.add(stream);
    if (!definition || !isId2(instance.id)) continue;
    for (const [id2, port] of definition.inputs) {
      inputs.set(`${instance.id}.${id2}`, { event: port.event, typeId: instance.type, hasHandler: definition.handlers.has(id2) });
    }
    for (const [id2, port] of definition.outputs) outputs.set(`${instance.id}.${id2}`, port);
  }
  return { inputs, outputs };
}
function missingHandlerIssue(path2, endpoint, typeId, portId, event) {
  return {
    path: path2,
    missingHandler: { endpoint, typeId, portId, event },
    message: `${endpoint} accepts ${event} events. Its component type ${typeId} has no handler for ${portId}, so the simulator cannot process an event arriving there. In ${typeId} behavior, select ${portId} and choose Add Handler.`
  };
}
function checkEndpoint(ports, address, path2, direction2, report, requireHandler = false) {
  const port = typeof address === "string" && ADDRESS2.test(address) && ports.get(address);
  if (!port) report(path2, `Choose an existing instance ${direction2} port.`);
  else if (requireHandler && !port.hasHandler) {
    const issue = missingHandlerIssue(path2, address, port.typeId, address.split(".")[1], port.event);
    report(path2, issue.message, { missingHandler: issue.missingHandler });
  }
  return port;
}
function hasCallCycle(graph) {
  const current = /* @__PURE__ */ new Set();
  const visited = /* @__PURE__ */ new Set();
  function visit(instance) {
    if (current.has(instance)) return true;
    if (visited.has(instance)) return false;
    current.add(instance);
    if ((graph.get(instance) || []).some(visit)) return true;
    current.delete(instance);
    visited.add(instance);
    return false;
  }
  return [...graph.keys()].some(visit);
}
function checkConnections2(connections, ports, report, forRun) {
  indexById(connections, report);
  const routes = /* @__PURE__ */ new Map();
  const calls2 = /* @__PURE__ */ new Map();
  for (const [link, path2] of connections) {
    const output = checkEndpoint(ports.outputs, link.from, `${path2}.from`, "output", report);
    const input = checkEndpoint(ports.inputs, link.to, `${path2}.to`, "input", report, forRun);
    if (output && input && output.event !== input.event) report(path2, "Both ports must have the same event type.");
    if (!MODES.includes(link.mode)) report(`${path2}.mode`, "Choose queued, blocking call, or dispatch.");
    checkQuantity(link.delayMs, `${path2}.delayMs`, report);
    if (link.weight !== void 0) {
      if (link.mode !== "dispatch") report(`${path2}.weight`, "Weights apply to dispatch connections.");
      checkQuantity(link.weight, `${path2}.weight`, report, { positive: true });
    }
    if (!output || !input) continue;
    if (!routes.has(link.from)) routes.set(link.from, { mode: link.mode, delayMs: link.delayMs, targets: /* @__PURE__ */ new Set() });
    const route2 = routes.get(link.from);
    if (route2.targets.has(link.to)) report(`${path2}.to`, "This output already connects to that input.");
    if (route2.mode !== link.mode) report(`${path2}.mode`, "Use one routing mode for each output.");
    if (route2.mode === "call" && route2.targets.size) report(`${path2}.mode`, "A blocking call output has exactly one destination.");
    if (route2.mode === "dispatch" && route2.delayMs !== link.delayMs) report(`${path2}.delayMs`, "Targets of a dispatch output must share the same delay.");
    route2.targets.add(link.to);
    if (link.mode === "call") {
      const sender = link.from.split(".")[0];
      if (!calls2.has(sender)) calls2.set(sender, []);
      calls2.get(sender).push(link.to.split(".")[0]);
    }
  }
  if (hasCallCycle(calls2)) report("connections", "Blocking calls contain a cycle. Use a queued connector for feedback.");
}
function checkWorkloadObservations(value, outputs, path2, report) {
  const entries = rows(value, path2, report, 16);
  indexById(entries, report);
  for (const [observation, item] of entries) {
    checkEndpoint(outputs, observation.output, `${item}.output`, "output", report);
    if (observation.deadlineMs !== void 0) checkQuantity(observation.deadlineMs, `${item}.deadlineMs`, report, { positive: true });
    const { requestClasses } = observation;
    if (requestClasses !== void 0 && (!Array.isArray(requestClasses) || requestClasses.length > 32 || requestClasses.some((value2) => !isId2(value2)) || new Set(requestClasses).size !== requestClasses.length)) {
      report(`${item}.requestClasses`, "Use up to 32 distinct request class identifiers.");
    }
  }
}
function checkWorkloads(workloads, ports, report, forRun) {
  indexById(workloads, report);
  if (forRun && workloads.length === 0) report("workloads", "Add at least one workload to run the simulation.");
  for (const [workload, path2] of workloads) {
    checkEndpoint(ports.inputs, workload.target, `${path2}.target`, "input", report, forRun);
    checkEndpoint(ports.outputs, workload.completion, `${path2}.completion`, "output", report);
    if (workload.requestClass !== void 0 && !isId2(workload.requestClass)) {
      report(`${path2}.requestClass`, "Enter a valid request class identifier.");
    }
    if (workload.assertions !== void 0) {
      for (const [assertion, item] of rows(workload.assertions, `${path2}.assertions`, report)) {
        checkEndpoint(ports.outputs, assertion.output, `${item}.output`, "output", report);
        checkInteger(assertion.count, 0, 1e4, `${item}.count`, report);
        if (assertion.withinMs !== void 0) checkQuantity(assertion.withinMs, `${item}.withinMs`, report);
      }
    }
    if (workload.observations !== void 0) checkWorkloadObservations(workload.observations, ports.outputs, `${path2}.observations`, report);
    if (!SCHEDULES.includes(workload.schedule)) report(`${path2}.schedule`, "Choose once, periodic, or Poisson arrivals.");
    if (workload.schedule === "once") {
      if (workload.intervalMs !== null) report(`${path2}.intervalMs`, "A one-time input has no interval.");
    } else {
      checkQuantity(workload.intervalMs, `${path2}.intervalMs`, report, { positive: true });
    }
    checkQuantity(workload.startMs, `${path2}.startMs`, report);
    if (workload.untilMs !== null) {
      checkQuantity(workload.untilMs, `${path2}.untilMs`, report);
      if (workload.untilMs < workload.startMs) report(`${path2}.untilMs`, "End the input window at or after its start.");
    }
    checkQuantity(workload.deadlineMs, `${path2}.deadlineMs`, report, { positive: true });
  }
}
function checkExperiment(experiment, report) {
  if (!isRecord(experiment)) {
    report("experiment", "Enter the experiment settings.");
    return;
  }
  checkQuantity(experiment.horizonMs, "experiment.horizonMs", report, { positive: true });
  checkInteger(experiment.replications, 1, 200, "experiment.replications", report);
  checkInteger(experiment.seed, 0, 4294967295, "experiment.seed", report);
  const { observationStartMs = 0, observationEndMs = experiment.horizonMs } = experiment;
  if (experiment.observationStartMs !== void 0 || experiment.observationEndMs !== void 0) {
    checkQuantity(observationStartMs, "experiment.observationStartMs", report);
    checkQuantity(observationEndMs, "experiment.observationEndMs", report, { positive: true });
    if (observationEndMs <= observationStartMs || observationEndMs > experiment.horizonMs) {
      report("experiment.observationWindow", "The observation window needs positive length within the experiment horizon.");
    }
  }
}
function validateModel(model, { forRun = false } = {}) {
  const issues = [];
  const report = (path2, message, detail = {}) => issues.push({ path: path2, message, ...detail });
  if (!isRecord(model) || model.version !== VERSION) {
    report("version", `Use an Architecture Studio model with version ${VERSION}.`);
    return issues;
  }
  if (typeof model.title !== "string" || !model.title.trim() || model.title.length > 120) {
    report("title", "Enter a design title with 1 to 120 characters.");
  }
  checkExperiment(model.experiment, report);
  const types = checkTypes(rows(model.types, "types", report), report);
  const hosts = checkHosts(rows(model.hosts, "hosts", report), report);
  const ports = indexPorts(rows(model.instances, "instances", report, 64), types, hosts, report);
  checkConnections2(rows(model.connections, "connections", report, 192), ports, report, forRun);
  checkWorkloads(rows(model.workloads, "workloads", report), ports, report, forRun);
  return issues;
}

// js/architecture-studio/router-policy.ts
function immutable(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(immutable);
    Object.freeze(value);
  }
  return value;
}
var routingLibrary = immutable({
  "round-robin": {
    version: 1,
    steps: [{ op: "rotate", cursor: "last" }, { op: "filter", field: "eligible" }, { op: "first" }],
    onChoose: [{ op: "advance", cursor: "last" }]
  },
  "uniform-random": {
    version: 1,
    steps: [{ op: "filter", field: "eligible" }, { op: "random" }]
  },
  "weighted-random": {
    version: 1,
    steps: [{ op: "filter", field: "eligible" }, { op: "filter", field: "positive-weight" }, { op: "random", weight: "weight" }]
  },
  "least-outstanding": {
    version: 1,
    steps: [{ op: "filter", field: "eligible" }, { op: "minimize", by: { field: "outstanding", ledger: "offers" } }, { op: "first" }],
    onChoose: [{ op: "reserve", ledger: "offers" }],
    onSettle: [{ op: "release", ledger: "offers" }]
  },
  "least-reported-queue": {
    version: 1,
    steps: [{ op: "filter", field: "eligible" }, { op: "minimize", by: { field: "queueLength" } }, { op: "first" }]
  },
  "capacity-aware": {
    version: 1,
    steps: [{ op: "filter", field: "admissible" }, { op: "minimize", by: { field: "load" } }, { op: "first" }]
  }
});
var legacyDispatchDefinition = routingLibrary["capacity-aware"];
var legacyDispatchTelemetry = immutable({ kind: "live" });
function resolveRoutingPolicy(policy = legacyDispatchDefinition) {
  const definition = typeof policy === "string" && Object.hasOwn(routingLibrary, policy) ? routingLibrary[policy] : policy;
  if (typeof definition === "string") throw new Error(`Unknown routing policy ${definition}.`);
  return JSON.parse(JSON.stringify(definition));
}
function resolveRoutingTelemetry(telemetry = { kind: "blind" }) {
  return { ...telemetry };
}
function reserve(ledger, attemptId, workerId) {
  if (ledger.attempts.has(attemptId)) return;
  ledger.attempts.set(attemptId, workerId);
  ledger.counts.set(workerId, (ledger.counts.get(workerId) ?? 0) + 1);
}
function release(ledger, attemptId) {
  const workerId = ledger.attempts.get(attemptId);
  if (workerId === void 0) return;
  ledger.attempts.delete(attemptId);
  const previous = ledger.counts.get(workerId);
  if (previous > 1) ledger.counts.set(workerId, previous - 1);
  else ledger.counts.delete(workerId);
}
var predicates = {
  eligible: (target) => target.eligible,
  admissible: (target) => target.admissible === true,
  "known-queue": (target) => target.queueLength !== null,
  "positive-weight": (target) => target.weight > 0
};
var EVIDENCE_LIMIT = 8;
function endpointSample(candidates) {
  return { count: candidates.length, endpoints: candidates.slice(0, EVIDENCE_LIMIT).map((target) => target.id) };
}
function rotate(candidates, pool, last) {
  const pivot = pool.findIndex((target) => target.id === last);
  if (pivot < 0) return candidates;
  const available = new Set(candidates);
  return [...pool.slice(pivot + 1), ...pool.slice(0, pivot + 1)].filter((target) => available.has(target));
}
function minimize(candidates, score) {
  let lowest = Infinity;
  const winners = [];
  for (const target of candidates) {
    const value = score(target);
    if (value < lowest) {
      lowest = value;
      winners.length = 0;
    }
    if (value === lowest) winners.push(target);
  }
  return winners;
}
function draw(candidates, weighted, value) {
  if (!weighted) return candidates[Math.floor(value * candidates.length)];
  const total = candidates.reduce((mass, target) => mass + target.weight, 0);
  const sample2 = value * total;
  let boundary = 0;
  for (const target of candidates) {
    boundary += target.weight;
    if (sample2 < boundary) return target;
  }
  return candidates[candidates.length - 1];
}
function createRoutingRuntime(definition) {
  const cursors = /* @__PURE__ */ new Map();
  const ledgers = /* @__PURE__ */ new Map();
  function score(metric, target) {
    if (metric.field === "outstanding") return ledgers.get(metric.ledger)?.counts.get(target.id) ?? 0;
    return target[metric.field] ?? Infinity;
  }
  function select(pool, random, evidence) {
    let candidates = pool;
    for (const step of definition.steps) {
      if (!candidates.length) return void 0;
      switch (step.op) {
        case "filter":
          candidates = candidates.filter(predicates[step.field]);
          evidence?.push({ ...step, result: endpointSample(candidates) });
          break;
        case "rotate": {
          const previous = cursors.get(step.cursor);
          candidates = rotate(candidates, pool, previous);
          evidence?.push({ ...step, previous: previous ?? null, result: endpointSample(candidates) });
          break;
        }
        case "minimize": {
          const scores2 = [];
          const evaluatedCount = candidates.length;
          candidates = minimize(candidates, (target) => {
            const value = score(step.by, target);
            if (evidence && scores2.length < EVIDENCE_LIMIT) scores2.push({ id: target.id, value: Number.isFinite(value) ? value : null });
            return value;
          });
          evidence?.push({ ...step, evaluatedCount, scores: scores2, result: endpointSample(candidates) });
          break;
        }
        case "first":
          evidence?.push({ ...step, order: endpointSample(candidates) });
          return candidates[0];
        case "random": {
          const weighted = step.weight === "weight";
          const drawable = weighted ? candidates.filter(predicates["positive-weight"]) : candidates;
          const value = drawable.length ? random() : null;
          evidence?.push({ op: step.op, order: endpointSample(drawable), draw: value, weighted });
          return value === null ? void 0 : draw(drawable, weighted, value);
        }
      }
    }
    return void 0;
  }
  return {
    choose(targets, attemptId, random, explain) {
      const steps = explain ? [] : void 0;
      const chosen = select(targets, random, steps);
      if (steps && explain) {
        explain({
          selected: chosen?.id ?? null,
          candidateCount: targets.length,
          candidates: targets.slice(0, EVIDENCE_LIMIT),
          selectedCandidate: chosen ?? null,
          steps
        });
      }
      if (!chosen) return void 0;
      for (const action of definition.onChoose ?? []) {
        if (action.op === "advance") cursors.set(action.cursor, chosen.id);
        else {
          const ledger = ledgers.get(action.ledger) ?? { attempts: /* @__PURE__ */ new Map(), counts: /* @__PURE__ */ new Map() };
          reserve(ledger, attemptId, chosen.id);
          ledgers.set(action.ledger, ledger);
        }
      }
      return chosen;
    },
    settle(attemptId) {
      for (const action of definition.onSettle ?? []) {
        const ledger = ledgers.get(action.ledger);
        if (ledger) release(ledger, attemptId);
      }
    },
    reset() {
      cursors.clear();
      ledgers.clear();
    }
  };
}

// js/architecture-studio/router-validation.ts
var IDENTIFIER = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var ADDRESS3 = /^[A-Za-z][A-Za-z0-9_-]{0,39}\.[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var predicates2 = /* @__PURE__ */ new Set(["eligible", "admissible", "known-queue", "positive-weight"]);
var scores = /* @__PURE__ */ new Set(["queueLength", "load", "weight", "outstanding"]);
var MAX_TIME_MS2 = 1e12;
function record(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isIdentifier(value) {
  return typeof value === "string" && IDENTIFIER.test(value);
}
function validateSelector(step, path2, report) {
  switch (step.op) {
    case "filter":
      if (typeof step.field !== "string" || !predicates2.has(step.field)) report(`${path2}.field`, "Choose a valid routing predicate.");
      break;
    case "rotate":
      if (!isIdentifier(step.cursor)) report(`${path2}.cursor`, "Name a routing cursor with a valid identifier.");
      break;
    case "minimize": {
      const { by } = step;
      if (!record(by) || typeof by.field !== "string" || !scores.has(by.field)) {
        report(`${path2}.by`, "Choose a supported routing score.");
      } else if (by.field === "outstanding" && !isIdentifier(by.ledger)) {
        report(`${path2}.by.ledger`, "Name an outstanding-offer ledger with a valid identifier.");
      }
      break;
    }
    case "first":
      break;
    case "random":
      if (step.weight !== void 0 && step.weight !== "weight") report(`${path2}.weight`, "Weight a draw by target weight, or omit weighting.");
      break;
    default:
      report(path2, "Choose filter, rotate, minimize, first, or random.");
  }
}
function validateSteps(steps, path2, report) {
  if (!Array.isArray(steps) || steps.length === 0 || steps.length > 32) {
    report(path2, "Enter one to 32 routing steps, ending in a picker.");
    return;
  }
  for (const [index, step] of steps.entries()) {
    const item = `${path2}[${index}]`;
    if (!record(step)) {
      report(item, "Enter a routing step object.");
      continue;
    }
    validateSelector(step, item, report);
    const chooses = step.op === "first" || step.op === "random";
    if (chooses !== (index === steps.length - 1)) report(item, "Only the final routing step picks a target.");
  }
}
function actionNames(actions, path2, operations, report) {
  const ledgers = /* @__PURE__ */ new Set();
  if (actions === void 0) return ledgers;
  if (!Array.isArray(actions) || actions.length > 16) {
    report(path2, "Enter up to 16 routing actions.");
    return ledgers;
  }
  for (const [index, action] of actions.entries()) {
    const item = `${path2}[${index}]`;
    if (!record(action) || typeof action.op !== "string" || !Object.hasOwn(operations, action.op)) {
      report(item, `Choose ${Object.keys(operations).join(" or ")}.`);
      continue;
    }
    const field2 = operations[action.op];
    const name = action[field2];
    if (!isIdentifier(name)) report(`${item}.${field2}`, `Name a ${field2} with a valid identifier.`);
    else if (field2 === "ledger") ledgers.add(name);
  }
  return ledgers;
}
function validatePolicy(policy, path2, report) {
  if (typeof policy === "string" && Object.hasOwn(routingLibrary, policy)) return;
  if (!record(policy) || policy.version !== 1) {
    report(path2, "Choose a library policy or enter a version 1 routing definition.");
    return;
  }
  validateSteps(policy.steps, `${path2}.steps`, report);
  const reserved = actionNames(policy.onChoose, `${path2}.onChoose`, { advance: "cursor", reserve: "ledger" }, report);
  const released2 = actionNames(policy.onSettle, `${path2}.onSettle`, { release: "ledger" }, report);
  if ([...reserved].some((ledger) => !released2.has(ledger))) {
    report(`${path2}.onSettle`, "Release each reserved ledger on terminal status.");
  }
}
function validateTelemetry(telemetry, path2, report) {
  if (telemetry === void 0) return;
  if (!record(telemetry) || typeof telemetry.kind !== "string" || !["blind", "live", "sampled"].includes(telemetry.kind)) {
    report(path2, "Choose blind, live, or sampled routing telemetry.");
    return;
  }
  for (const field2 of ["periodMs", "delayMs", "maxAgeMs", "terminalDelayMs"]) {
    const value = telemetry[field2];
    const requiresPeriod = field2 === "periodMs" && telemetry.kind === "sampled";
    if (value === void 0 && !requiresPeriod) continue;
    const positive = field2 === "periodMs";
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || positive && value === 0 || value > MAX_TIME_MS2) {
      report(`${path2}.${field2}`, `Enter a finite time ${positive ? "greater than zero" : "at least zero"} and at most ${MAX_TIME_MS2} ms.`);
    }
  }
}
function validateWeights(weights, path2, report) {
  if (weights === void 0) return;
  if (!record(weights)) {
    report(path2, "Enter weights keyed by destination port.");
    return;
  }
  for (const [destination, value] of Object.entries(weights)) {
    if (!ADDRESS3.test(destination) || typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > 1e12) {
      report(`${path2}.${destination}`, "Give an instance.port destination a positive finite weight of at most one trillion.");
    }
  }
}
function otherConnectionModes(model) {
  const instances = (Array.isArray(model.instances) ? model.instances : []).filter(record);
  const byId = new Map(instances.map((instance) => [instance.id, instance.type]));
  const result = /* @__PURE__ */ new Map();
  const connections = (Array.isArray(model.connections) ? model.connections : []).filter(record);
  for (const link of connections) {
    if (link.mode === "dispatch" || typeof link.from !== "string") continue;
    const [instance, output] = link.from.split(".");
    if (!byId.has(instance) || !output) continue;
    const type = byId.get(instance);
    const ports = result.get(type) ?? /* @__PURE__ */ new Set();
    ports.add(output);
    result.set(type, ports);
  }
  return result;
}
function validateRouting(model) {
  const issues = [];
  if (!record(model) || !Array.isArray(model.types)) return issues;
  const report = (path2, message) => {
    issues.push({ path: path2, message });
  };
  const otherModes = otherConnectionModes(model);
  for (const [typeIndex, type] of model.types.entries()) {
    if (!record(type) || type.routes === void 0) continue;
    const path2 = `types[${typeIndex}].routes`;
    if (!Array.isArray(type.routes) || type.routes.length > 32) {
      report(path2, "Enter up to 32 routing attachments.");
      continue;
    }
    const outputs = new Set((Array.isArray(type.outputs) ? type.outputs : []).filter(record).map((port) => port.id));
    const attached = /* @__PURE__ */ new Set();
    for (const [routeIndex, route2] of type.routes.entries()) {
      const item = `${path2}[${routeIndex}]`;
      if (!record(route2)) {
        report(item, "Enter a routing attachment object.");
        continue;
      }
      const { output } = route2;
      if (!isIdentifier(output) || !outputs.has(output)) report(`${item}.output`, "Choose an output on this component type.");
      else if (attached.has(output)) report(`${item}.output`, "Each output can have one routing attachment.");
      else if (otherModes.get(type.id)?.has(output)) report(`${item}.output`, "A routed output must use dispatch connections.");
      if (typeof output === "string") attached.add(output);
      validatePolicy(route2.policy, `${item}.policy`, report);
      validateTelemetry(route2.telemetry, `${item}.telemetry`, report);
      validateWeights(route2.weights, `${item}.weights`, report);
    }
  }
  return issues;
}

// js/architecture-studio/design-rules-tactics.ts
var template = { named: "instanceId" };
var receiver = { receiverOf: "connectionId" };
var tacticDefinitions = {
  "replicate-and-distribute": {
    id: "replicate-and-distribute",
    label: "Replicate and distribute",
    applicability: [
      { kind: "instance-exists", instance: template },
      { kind: "point-bindings-only", instance: template },
      { kind: "compatible-replica-ingress", instance: template, ingress: "ingressConnectionId" },
      { kind: "valid-replica-placement", ingress: "ingressConnectionId", placements: "replicas", distinctByDefault: true },
      { kind: "no-self-binding", instance: template }
    ],
    operations: [
      { kind: "copy-instances", source: template, placements: "replicas" },
      { kind: "copy-outgoing-bindings", source: template, placements: "replicas" },
      { kind: "set-dispatch-mode", ingress: "ingressConnectionId" },
      { kind: "copy-dispatch-bindings", ingress: "ingressConnectionId", placements: "replicas" }
    ],
    consequences: [
      { metric: "dispatch-attempts", comparison: "report", evidence: "first-trace", scope: "replica-ingress" },
      { metric: "deadline-fraction", comparison: "at-least-before", evidence: "replications", scope: "workloads" },
      { metric: "p95-latency-ms", comparison: "report", evidence: "replications", scope: "workloads" },
      { metric: "mean-energy-j", comparison: "report", evidence: "replications" }
    ]
  },
  "increase-waiting-capacity": {
    id: "increase-waiting-capacity",
    label: "Increase waiting capacity",
    applicability: [
      { kind: "instance-exists", instance: template },
      { kind: "valid-capacity", instance: template, amount: "capacity", increaseOnly: true }
    ],
    operations: [{ kind: "set-waiting-capacity", instance: template, value: "capacity" }],
    consequences: [
      { metric: "rejections", comparison: "at-most-before", evidence: "replications", scope: "named-instance" },
      { metric: "mean-queue-wait-ms", comparison: "report", evidence: "first-trace", scope: "named-instance" },
      { metric: "p95-latency-ms", comparison: "report", evidence: "replications", scope: "workloads" },
      { metric: "deadline-fraction", comparison: "report", evidence: "replications", scope: "workloads" }
    ]
  },
  "decouple-blocking": {
    id: "decouple-blocking",
    label: "Decouple a blocking branch",
    applicability: [
      { kind: "blocking-branch", link: "connectionId" },
      { kind: "valid-capacity", instance: receiver, amount: "capacity" },
      { kind: "observation-exists", workload: "workloadId", output: "branchCompletion", deadline: "branchDeadlineMs" }
    ],
    operations: [
      { kind: "replace-connection-mode", link: "connectionId", mode: "queue", delay: "delayMs" },
      { kind: "set-waiting-capacity", instance: receiver, value: "capacity" }
    ],
    consequences: [
      { metric: "deadline-fraction", comparison: "at-least-before", evidence: "replications", scope: "selected-workload" },
      { metric: "branch-completions", comparison: "every-eligible", evidence: "first-trace", scope: "observed-branch" }
    ]
  }
};
var TacticApplicationError = class extends Error {
  issues;
  constructor(issues) {
    super(`${issues[0].path}: ${issues[0].message}`);
    this.name = "TacticApplicationError";
    this.issues = issues;
  }
};
function instanceOwner(address) {
  return address.split(".")[0];
}
function renameOwner(address, newOwner) {
  return `${newOwner}.${address.split(".")[1]}`;
}
function findConnection(model, args, parameter) {
  return model.connections.find((link) => link.id === args[parameter]);
}
function findInstance(model, args, reference) {
  const id2 = "named" in reference ? args[reference.named] : findConnection(model, args, reference.receiverOf)?.to.split(".")[0];
  return model.instances.find((instance) => instance.id === id2);
}
function replicaPool(model, ingress) {
  const routes = model.connections.filter((link) => link.from === ingress.from);
  const instances = new Map(model.instances.map((instance) => [instance.id, instance]));
  return { routes, participants: routes.map((link) => instances.get(instanceOwner(link.to))) };
}
function validatePlacements(model, ingress, placements, distinct) {
  const { participants } = replicaPool(model, ingress);
  const hosts = new Set(model.hosts.map((host) => host.id));
  const allocated = new Set(participants.map((instance) => instance.host));
  if (!Array.isArray(placements) || placements.length === 0) {
    return { path: "replicas", message: "Name at least one new replica and its existing host." };
  }
  if (distinct && allocated.size !== participants.length) {
    return { path: "replicas", message: "The existing pool already shares a physical host." };
  }
  const names = new Set(model.instances.map((instance) => instance.id));
  for (const placement of placements) {
    if (!placement || typeof placement.id !== "string" || names.has(placement.id) || !hosts.has(placement.host)) {
      return { path: "replicas", message: "Each replica needs an unused identifier and an existing host." };
    }
    if (distinct && allocated.has(placement.host)) {
      return { path: "replicas", message: `Host ${placement.host} already carries a replica. Choose a distinct host or allow co-location explicitly.` };
    }
    names.add(placement.id);
    allocated.add(placement.host);
  }
}
function outputExists(model, address) {
  if (typeof address !== "string") return false;
  const [id2, port, extra] = address.split(".");
  const type = model.instances.find((instance) => instance.id === id2)?.type;
  return extra === void 0 && !!model.types.find((item) => item.id === type)?.outputs.some((output) => output.id === port);
}
function checkPredicate(model, args, predicate, namedBindings2) {
  switch (predicate.kind) {
    case "point-bindings-only": {
      const instance = findInstance(model, args, predicate.instance);
      const connector = instance && namedBindings2.get(instance.id);
      if (connector) return {
        path: "instanceId",
        message: `The named connector ${connector} attaches to this instance. This tactic copies point bindings. Place and attach replicas explicitly for this protocol.`
      };
      break;
    }
    case "instance-exists":
      if (!findInstance(model, args, predicate.instance)) return { path: "instanceId", message: "Choose an existing instance." };
      break;
    case "compatible-replica-ingress": {
      const instance = findInstance(model, args, predicate.instance);
      const ingress = findConnection(model, args, predicate.ingress);
      if (!ingress || !instance) return { path: predicate.ingress, message: "Choose an existing incoming connection to the template instance." };
      const { participants, routes } = replicaPool(model, ingress);
      if (instanceOwner(ingress.to) !== instance.id || participants.some((item) => item.type !== instance.type) || routes.some((link) => link.to.split(".")[1] !== ingress.to.split(".")[1]) || participants.some((item) => item.id === instanceOwner(ingress.from)) || ingress.mode !== "dispatch" && routes.length !== 1) {
        return { path: predicate.ingress, message: "Choose a direct single-delivery ingress from outside the pool to the template input." };
      }
      break;
    }
    case "valid-replica-placement": {
      const ingress = findConnection(model, args, predicate.ingress);
      if (ingress) return validatePlacements(model, ingress, args[predicate.placements], args.requireDistinctHosts ?? predicate.distinctByDefault);
      break;
    }
    case "no-self-binding": {
      const id2 = findInstance(model, args, predicate.instance)?.id;
      if (id2 && model.connections.some((link) => instanceOwner(link.from) === id2 && instanceOwner(link.to) === id2)) {
        return { path: "instanceId", message: "The template has a self-connection. Bind that feedback explicitly before replicating." };
      }
      break;
    }
    case "valid-capacity": {
      const instance = findInstance(model, args, predicate.instance);
      if (!instance) return { path: "capacity", message: "Choose an existing receiver for the waiting queue." };
      const amount2 = args[predicate.amount];
      const minimum = predicate.increaseOnly ? instance.queue + 1 : 0;
      if (typeof amount2 !== "number" || !Number.isInteger(amount2) || amount2 < minimum || amount2 > 1e4) {
        return { path: predicate.amount, message: `Enter a whole number from ${minimum} to 10000 for waiting capacity.` };
      }
      break;
    }
    case "blocking-branch": {
      const link = findConnection(model, args, predicate.link);
      if (link?.mode !== "call" || instanceOwner(link.from) === instanceOwner(link.to)) {
        return { path: predicate.link, message: "Choose a blocking call to a separate consumer." };
      }
      break;
    }
    case "observation-exists": {
      const workload = model.workloads.find((item) => item.id === args[predicate.workload]);
      if (!workload) return { path: predicate.workload, message: "Choose the workload that records the original obligation." };
      const output = args[predicate.output];
      if (output === workload.completion || !outputExists(model, output)) {
        return { path: predicate.output, message: "Choose a valid branch output different from the original completion output." };
      }
      const deadline = args[predicate.deadline];
      if (typeof deadline !== "number" || !Number.isFinite(deadline) || deadline <= 0) {
        return { path: predicate.deadline, message: "Enter a positive, finite branch deadline in milliseconds." };
      }
      break;
    }
  }
}
function snapshot(value) {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) snapshot(child);
  return Object.freeze(value);
}
function copyModel(model) {
  return JSON.parse(JSON.stringify(model));
}
function uniqueConnectionId(model, original, replica) {
  const used = new Set(model.connections.map((link) => link.id));
  const stem = `${original}-${replica}`;
  let id2 = stem.slice(0, 40);
  for (let i = 2; used.has(id2); i += 1) {
    const suffix = `-${i}`;
    id2 = `${stem.slice(0, 40 - suffix.length)}${suffix}`;
  }
  return id2;
}
function addConnection(model, edits, copied, replica, endpoint) {
  const id2 = uniqueConnectionId(model, copied.id, replica.id);
  const link = { ...copied, id: id2, [endpoint]: renameOwner(copied[endpoint], replica.id) };
  model.connections.push(link);
  edits.push({ kind: "add", collection: "connections", id: id2, after: link, copiedFrom: { sourceId: copied.id, replicaId: replica.id } });
  return link;
}
function carryDispatchWeights(model, edits, original, copies) {
  const from = model.instances.find((instance) => instance.id === instanceOwner(original.from));
  const type = model.types.find((item) => item.id === from?.type);
  const routing = type?.routes?.find((route2) => route2.output === original.from.split(".")[1]);
  const weights = routing?.weights;
  if (!type || !routing || !weights || !Object.hasOwn(weights, original.to)) return;
  routing.weights = { ...weights, ...Object.fromEntries(copies.map((link) => [link.to, weights[original.to]])) };
  edits.push({ kind: "replace", collection: "types", id: type.id, field: "routing weights", before: weights, after: routing.weights });
}
function applyOperation(model, args, operation, edits) {
  switch (operation.kind) {
    case "copy-instances": {
      const source = findInstance(model, args, operation.source);
      const streams = new Set(model.instances.map((instance) => instance.streamId ?? instance.id));
      for (const replica of args[operation.placements]) {
        const preferredStream = replica.streamId ?? replica.id;
        let streamId = preferredStream;
        for (let suffix = 2; streams.has(streamId); suffix += 1) streamId = `replica/${preferredStream}/${suffix}`;
        streams.add(streamId);
        const instance = { ...source, id: replica.id, host: replica.host, streamId };
        model.instances.push(instance);
        edits.push({ kind: "add", collection: "instances", id: instance.id, after: instance, copiedFrom: { sourceId: source.id, replicaId: replica.id } });
      }
      break;
    }
    case "copy-outgoing-bindings": {
      const source = findInstance(model, args, operation.source);
      const outgoing = model.connections.filter((link) => instanceOwner(link.from) === source.id);
      for (const replica of args[operation.placements]) {
        for (const link of outgoing) addConnection(model, edits, link, replica, "from");
      }
      break;
    }
    case "set-dispatch-mode": {
      const ingress = findConnection(model, args, operation.ingress);
      if (ingress.mode !== "dispatch") {
        edits.push({ kind: "replace", collection: "connections", id: ingress.id, field: "mode", before: ingress.mode, after: "dispatch" });
        ingress.mode = "dispatch";
      }
      break;
    }
    case "copy-dispatch-bindings": {
      const ingress = findConnection(model, args, operation.ingress);
      const copies = args[operation.placements].map((replica) => addConnection(model, edits, ingress, replica, "to"));
      carryDispatchWeights(model, edits, ingress, copies);
      break;
    }
    case "set-waiting-capacity": {
      const instance = findInstance(model, args, operation.instance);
      const value = args[operation.value];
      if (instance.queue === value) break;
      edits.push({ kind: "replace", collection: "instances", id: instance.id, field: "queue", before: instance.queue, after: value });
      instance.queue = value;
      break;
    }
    case "replace-connection-mode": {
      const link = findConnection(model, args, operation.link);
      const delay = args[operation.delay];
      edits.push({ kind: "replace", collection: "connections", id: link.id, field: "mode", before: link.mode, after: operation.mode });
      if (link.delayMs !== delay) edits.push({ kind: "replace", collection: "connections", id: link.id, field: "delayMs", before: link.delayMs, after: delay });
      link.mode = operation.mode;
      link.delayMs = delay;
      break;
    }
  }
}
function materializeConsequences(model, args, definition) {
  return definition.consequences.flatMap(({ scope, ...consequence }) => {
    switch (scope) {
      case "workloads":
        return model.workloads.map((workload) => ({ ...consequence, workloadId: workload.id }));
      case "named-instance":
        return [{ ...consequence, instanceId: args.instanceId }];
      case "selected-workload":
        return [{ ...consequence, workloadId: args.workloadId }];
      case "replica-ingress": {
        const ingress = findConnection(model, args, "ingressConnectionId");
        return [{ ...consequence, destinations: args.replicas.map((replica) => renameOwner(ingress.to, replica.id)) }];
      }
      case "observed-branch":
        return [{
          ...consequence,
          observation: { kind: "workload", workloadId: args.workloadId, output: args.branchCompletion, withinMs: args.branchDeadlineMs }
        }];
      default:
        return [consequence];
    }
  });
}
function planTactic(model, request, namedBindings2 = /* @__PURE__ */ new Map()) {
  if (!request || typeof request.id !== "string" || !Object.hasOwn(tacticDefinitions, request.id)) {
    throw new TacticApplicationError([{ path: "id", message: "Choose a known tactic." }]);
  }
  const initialIssues = [...validateModel(model), ...validateRouting(model)];
  if (initialIssues.length) throw new TacticApplicationError(initialIssues);
  const definition = tacticDefinitions[request.id];
  const issues = definition.applicability.flatMap((predicate) => checkPredicate(model, request, predicate, namedBindings2) ?? []);
  if (issues.length) throw new TacticApplicationError(issues);
  const after = copyModel(model);
  const edits = [];
  for (const operation of definition.operations) applyOperation(after, request, operation, edits);
  const postconditions = [...validateModel(after), ...validateRouting(after)];
  if (postconditions.length) throw new TacticApplicationError(postconditions);
  return snapshot({ id: request.id, before: copyModel(model), after, edits, consequences: materializeConsequences(model, request, definition) });
}
function branchEvidence(result, observation) {
  if (result.traceTruncated) return { value: null };
  const arrivals = /* @__PURE__ */ new Map();
  const emissions = /* @__PURE__ */ new Map();
  for (const entry of result.trace) {
    if (entry.request === null) continue;
    if (entry.event === "Arrival" && (entry.definition === observation.workloadId || entry.detail === `Workload ${observation.workloadId}`)) {
      const start = result.experiment.observationStartMs ?? 0;
      const end = result.experiment.observationEndMs ?? result.experiment.horizonMs;
      if (entry.timeMs >= start && entry.timeMs < end && entry.timeMs + observation.withinMs <= result.experiment.horizonMs) {
        arrivals.set(entry.request, entry.timeMs);
      }
    } else if (entry.event === "Output" && entry.subject === observation.output) {
      const start = arrivals.get(entry.request);
      if (start !== void 0 && entry.timeMs - start <= observation.withinMs) {
        emissions.set(entry.request, (emissions.get(entry.request) ?? 0) + 1);
      }
    }
  }
  const eligible = arrivals.size;
  const value = [...emissions.values()].filter((count) => count === 1).length;
  return { value: eligible ? value : null, eligible };
}
function recordedWaiting(result, instanceId) {
  if (result.traceTruncated) return null;
  const admitted = /* @__PURE__ */ new Map();
  const waitTimes = [];
  for (const entry of result.trace) {
    if (instanceOwner(entry.subject) !== instanceId) continue;
    const key = entry.invocation ?? `${entry.request}:${entry.subject}`;
    if (entry.event === "Admitted") {
      const times = admitted.get(key) ?? [];
      times.push(entry.timeMs);
      admitted.set(key, times);
    } else if (entry.event === "Service starts" || entry.event === "Aborted") {
      const start = admitted.get(key)?.shift();
      if (start !== void 0 && entry.event === "Service starts") waitTimes.push(entry.timeMs - start);
    }
  }
  return waitTimes.length ? waitTimes.reduce((total, value) => total + value, 0) / waitTimes.length : null;
}
function matchingDispatch(entry, observation) {
  return entry.event === "Dispatched" && (observation.destinations?.includes(entry.subject) ?? false);
}
function measuredConsequence(result, definition) {
  const workload = result.simulated.workloads.find((item) => item.id === definition.workloadId);
  switch (definition.metric) {
    case "dispatch-attempts":
      return { value: result.traceTruncated ? null : result.trace.filter((entry) => matchingDispatch(entry, definition)).length };
    case "mean-queue-wait-ms":
      return { value: recordedWaiting(result, definition.instanceId) };
    case "rejections":
      return { value: result.simulated.instances.find((item) => item.id === definition.instanceId)?.rejected ?? null };
    case "mean-energy-j":
      return { value: result.simulated.energyJ.mean };
    case "p95-latency-ms":
      return { value: workload?.latency.p95Ms ?? null };
    case "deadline-fraction":
      return { value: (workload?.successfulDeadlineProbability ?? workload?.deadlineProbability)?.mean ?? null };
    case "branch-completions":
      return definition.observation ? branchEvidence(result, definition.observation) : { value: null };
  }
}
function assessment(comparison, before, after, eligible) {
  if (before === null || after === null) return "unavailable";
  switch (comparison) {
    case "report":
      return "observed";
    case "at-least-before":
      return after >= before ? "met" : "unmet";
    case "at-most-before":
      return after <= before ? "met" : "unmet";
    case "every-eligible":
      return after === eligible ? "met" : "unmet";
  }
}
function evaluateTacticConsequences(plan, before, after) {
  const matched = before.experiment.horizonMs === after.experiment.horizonMs && before.experiment.seed === after.experiment.seed && before.experiment.replications === after.experiment.replications && before.experiment.observationStartMs === after.experiment.observationStartMs && before.experiment.observationEndMs === after.experiment.observationEndMs;
  return plan.consequences.map((definition) => {
    const start = measuredConsequence(before, definition);
    const finish = measuredConsequence(after, definition);
    return {
      definition,
      before: start.value,
      after: finish.value,
      eligibleBefore: start.eligible,
      eligibleAfter: finish.eligible,
      status: matched ? assessment(definition.comparison, start.value, finish.value, finish.eligible) : "unavailable"
    };
  });
}

// js/architecture-studio/named-connectors.ts
function role(id2, direction2, event = "Event", phase2) {
  return { id: id2, direction: direction2, event, ...phase2 && { phase: phase2 } };
}
function protocol(definition) {
  const roles = definition.roles.map((entry) => Object.freeze(entry));
  return Object.freeze({
    ...definition,
    roles: Object.freeze(roles),
    defaults: Object.freeze(definition.defaults),
    operations: Object.freeze(definition.operations),
    maximum: Object.freeze(definition.maximum)
  });
}
var fanout = { input: 64, output: 64 };
var namedConnectorProtocols = Object.freeze({
  broadcast: protocol({
    label: "Broadcast",
    roles: [role("sender", "input"), role("receiver", "output")],
    defaults: { delayMs: 0 },
    operations: ["select-all", "transfer"],
    maximum: fanout
  }),
  "publish-subscribe": protocol({
    label: "Publish\u2013subscribe",
    roles: [role("publisher", "input"), role("subscriber", "output")],
    defaults: { delayMs: 0 },
    operations: ["match-subscription", "transfer"],
    maximum: fanout
  }),
  pipe: protocol({
    label: "Pipe",
    roles: [role("writer", "input"), role("reader", "output")],
    defaults: { delayMs: 0, capacity: 8, overflow: "block" },
    operations: ["enqueue-fifo", "transfer", "notify-ready"],
    maximum: { input: 1, output: 1 }
  }),
  "message-queue": protocol({
    label: "Message queue",
    roles: [role("producer", "input"), role("consumer", "output")],
    defaults: { delayMs: 0, capacity: 8, overflow: "drop", retryMs: 1 },
    operations: ["enqueue-fifo", "transfer", "poll-ready"],
    maximum: { input: 64, output: 1 }
  }),
  "competing-queue": protocol({
    label: "Competing-consumer queue",
    roles: [role("producer", "input"), role("consumer", "output")],
    defaults: { delayMs: 0, capacity: 8, overflow: "drop", retryMs: 1 },
    operations: ["enqueue-fifo", "choose-ready", "transfer", "poll-ready"],
    maximum: fanout
  }),
  "correlated-join": protocol({
    label: "Correlated AND join",
    roles: [role("branch", "input"), role("complete", "output")],
    defaults: { delayMs: 0 },
    operations: ["transfer", "collect-branch", "release-complete"],
    maximum: { input: 64, output: 1 }
  }),
  "call-return": protocol({
    label: "Call\u2013return",
    roles: [
      role("caller", "input", "Request", "request"),
      role("callee", "output", "Request", "request"),
      role("response", "input", "Reply", "reply"),
      role("return", "output", "Reply", "reply")
    ],
    defaults: { delayMs: 0, replyDelayMs: 0, timeoutMs: 1e3, blocking: true },
    operations: ["open-call", "transfer", "match-reply", "settle-call"],
    maximum: fanout
  })
});
var identifier = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var id = (value) => typeof value === "string" && identifier.test(value);
var row = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value));
var kind = (value) => typeof value === "string" && Object.hasOwn(namedConnectorProtocols, value);
var direction = (value) => value === "input" || value === "output";
var phase = (value) => value === "request" || value === "reply";
var owner = (endpoint) => endpoint.split(".")[0];
function records2(value, path2, report, limit = 64) {
  if (!Array.isArray(value) || value.length > limit) {
    report(path2, `Enter a list of up to ${limit} records.`);
    return [];
  }
  return value.flatMap((record2, index) => {
    const field2 = `${path2}[${index}]`;
    if (row(record2)) return [[record2, field2]];
    report(field2, "Enter an object.");
    return [];
  });
}
function checkSettings(value, defaults, path2, report) {
  if (!row(value)) {
    report(path2, "Enter a connector settings object.");
    return false;
  }
  let valid = true;
  for (const [key, setting] of Object.entries(value)) {
    if (!Object.hasOwn(defaults, key)) {
      report(`${path2}.${key}`, "This setting is unavailable for the selected protocol.");
      valid = false;
      continue;
    }
    const minimum = key === "retryMs" || key === "timeoutMs" ? Number.MIN_VALUE : 0;
    const number = typeof setting === "number" && Number.isFinite(setting) && setting >= minimum;
    const checks = {
      capacity: number && Number.isInteger(setting) && setting <= 1e4,
      overflow: setting === "drop" || setting === "block",
      blocking: typeof setting === "boolean"
    };
    if (!(checks[key] ?? (number && setting <= 1e12))) {
      report(`${path2}.${key}`, key === "capacity" ? "Enter a waiting capacity from 0 to 10000." : key === "overflow" ? "Choose drop or block." : key === "blocking" ? "Enter true or false." : "Enter a finite time in milliseconds within the supported range.");
      valid = false;
    }
  }
  return valid;
}
function checkRoles(value, protocol2, path2, report) {
  const roles = [];
  const names = /* @__PURE__ */ new Set();
  for (const [role2, field2] of records2(value, path2, report, protocol2.roles.length)) {
    const { id: name, direction: orientation, event, phase: stage } = role2;
    if (!id(name) || names.has(name)) report(`${field2}.id`, "Use a unique role identifier.");
    else names.add(name);
    if (!direction(orientation)) report(`${field2}.direction`, "Choose input or output from the connector\u2019s perspective.");
    if (!id(event)) report(`${field2}.event`, "Name an event type.");
    if (!protocol2.roles.some((candidate) => candidate.phase === stage)) report(`${field2}.phase`, "Choose a phase used by this protocol.");
    if (id(name) && direction(orientation) && id(event)) roles.push({ id: name, direction: orientation, event, ...phase(stage) && { phase: stage } });
  }
  for (const expected of protocol2.roles) {
    const count = roles.filter((role2) => role2.direction === expected.direction && role2.phase === expected.phase).length;
    if (count !== 1) report(path2, `Declare one ${expected.phase ? `${expected.phase} ` : ""}${expected.direction} role.`);
  }
  for (const input of roles.filter((role2) => role2.direction === "input")) {
    const output = roles.find((role2) => role2.direction === "output" && role2.phase === input.phase);
    if (output && output.event !== input.event) report(path2, "The input and output for the same phase must carry the same event type.");
  }
  return roles;
}
function readTypes(value, report) {
  const result = /* @__PURE__ */ new Map();
  for (const [record2, path2] of records2(value === void 0 ? [] : value, "connectorTypes", report)) {
    const { id: name, kind: program, roles, settings } = record2;
    if (!id(name) || result.has(name)) {
      report(`${path2}.id`, "Use a unique connector type identifier.");
      continue;
    }
    if (!kind(program)) {
      report(`${path2}.kind`, "Choose a supported connector protocol.");
      continue;
    }
    const descriptor = namedConnectorProtocols[program];
    const fields = checkRoles(roles, descriptor, `${path2}.roles`, report);
    const defaults = settings !== void 0 && checkSettings(settings, descriptor.defaults, `${path2}.settings`, report) ? settings : void 0;
    result.set(name, { id: name, kind: program, roles: fields, settings: defaults });
  }
  return result;
}
function signatures(model) {
  const groups = [...model.types, ...model.assemblyLibrary ?? []].map((template2) => {
    const ports = /* @__PURE__ */ new Map();
    for (const direction2 of ["input", "output"]) {
      for (const { id: id2, event } of template2[`${direction2}s`]) ports.set(id2, { direction: direction2, event });
    }
    return [template2, ports];
  });
  const primitive = new Map(groups.slice(0, model.types.length).map(([item, ports]) => [item.id, ports]));
  const compound = new Map(groups.slice(model.types.length).map(([item, ports]) => [item.id, ports]));
  return (scope) => new Map([
    ...scope.instances.map((item) => [item.id, primitive.get(item.type)]),
    ...(scope.assemblies ?? []).map((item) => [item.id, compound.get(item.definition)])
  ]);
}
function attachmentPort(members, endpoint) {
  if (typeof endpoint !== "string") return void 0;
  const [member, port, extra] = endpoint.split(".");
  return extra === void 0 ? members.get(member)?.get(port) : void 0;
}
function readAttachments(value, type, members, connector, report) {
  const roles = new Map(type.roles.map((role2) => [role2.id, role2]));
  const attachments = [];
  const endpoints = /* @__PURE__ */ new Set();
  for (const [binding, field2] of records2(value, connector.path, report, 128)) {
    const { role: name, endpoint, match } = binding;
    const role2 = typeof name === "string" ? roles.get(name) : void 0;
    if (!role2) {
      report(`${field2}.role`, "Choose a role on the selected connector type.");
      continue;
    }
    const port = attachmentPort(members, endpoint);
    const required = role2.direction === "input" ? "output" : "input";
    const roleName = `${connector.name}.${role2.id}`;
    if (typeof endpoint !== "string" || !port) {
      report(`${field2}.endpoint`, `Connect ${roleName} to an existing component ${required} that carries ${role2.event}.`);
      continue;
    }
    if (port.direction !== required || port.event !== role2.event) {
      report(`${field2}.endpoint`, `${roleName} requires a component ${required} carrying ${role2.event}. ${endpoint} is an ${port.direction} carrying ${port.event}. Choose a matching port for this attachment.`);
      continue;
    }
    if (endpoints.has(endpoint)) report(`${field2}.endpoint`, "Attach this member port only once to this connector.");
    endpoints.add(endpoint);
    if (match !== void 0 && (type.kind !== "publish-subscribe" || role2.direction !== "output" || !id(match))) {
      report(`${field2}.match`, "Match one topic identifier on a subscriber attachment, or omit the match.");
    }
    attachments.push({
      role: role2.id,
      endpoint,
      authoredEndpoint: endpoint,
      direction: role2.direction,
      event: role2.event,
      ...role2.phase && { phase: role2.phase },
      ...typeof match === "string" && { match },
      path: field2
    });
  }
  return attachments;
}
function checkedCounts(connector, roles, report, forRun) {
  const { id: name, kind: kind2, attachments, path: path2 } = connector;
  const field2 = `${path2}.attachments`;
  if (kind2 !== "call-return") {
    const maximum = namedConnectorProtocols[kind2].maximum;
    for (const direction2 of ["input", "output"]) {
      const count = attachments.filter((binding) => binding.direction === direction2).length;
      if (count > maximum[direction2]) report(field2, `This protocol accepts up to ${maximum[direction2]} ${direction2} attachment(s).`);
      const minimum = kind2 === "correlated-join" && direction2 === "input" ? 2 : 1;
      if (forRun && count < minimum) {
        const role2 = roles.find((item) => item.direction === direction2);
        const memberDirection = direction2 === "input" ? "output" : "input";
        const ports = minimum === 1 ? `a component ${memberDirection} port` : `two distinct component ${memberDirection} ports`;
        const participants = kind2 === "publish-subscribe" ? direction2 === "input" ? " publisher" : " subscriber" : "";
        report(
          field2,
          `Connect ${name}.${role2.id} to ${ports} carrying ${role2.event}.${participants ? ` The bus needs a${participants} before it can run.` : ""}`,
          { connectorRole: role2.id }
        );
      }
    }
    return;
  }
  const service2 = attachments.filter((binding) => binding.phase === "request" && binding.direction === "output");
  const response = attachments.filter((binding) => binding.phase === "reply" && binding.direction === "input");
  if (service2.length > 1 || response.length > 1) report(field2, "A call\u2013return connector has one callee request and one callee reply attachment.");
  const senders = attachments.filter((binding) => binding.phase === "request" && binding.direction === "input");
  const receivers = attachments.filter((binding) => binding.phase === "reply" && binding.direction === "output");
  for (const alternatives of [senders, receivers]) {
    if (alternatives.length > namedConnectorProtocols[kind2].maximum.input - 1) report(field2, "Use at most 63 calling members.");
    const memberNames = alternatives.map((binding) => owner(binding.authoredEndpoint));
    if (new Set(memberNames).size < memberNames.length) report(field2, "Use one request and one return port for each calling member.");
  }
  if (!forRun) return;
  checkCallPairing(name, field2, roles, { service: service2[0], response: response[0], senders, receivers }, report);
}
function checkCallPairing(name, field2, roles, { service: service2, response, senders, receivers }, report) {
  const roleFor = (phase2, direction2) => roles.find((arm) => arm.phase === phase2 && arm.direction === direction2);
  const missing = (role2, guidance) => report(
    field2,
    `Connect ${name}.${role2.id} ${guidance}`,
    { connectorRole: role2.id }
  );
  if (!service2) {
    const role2 = roleFor("request", "output");
    missing(role2, `to the callee\u2019s input port carrying ${role2.event}.`);
  }
  if (!response) {
    const role2 = roleFor("reply", "input");
    missing(role2, service2 ? `to a ${role2.event} output on ${owner(service2.authoredEndpoint)}, the member receiving the request.` : `to the callee\u2019s output port carrying ${role2.event}.`);
  } else if (service2 && owner(response.authoredEndpoint) !== owner(service2.authoredEndpoint)) {
    report(
      `${response.path}.endpoint`,
      `${name}.${response.role} is attached to ${response.authoredEndpoint}, but requests go to ${service2.authoredEndpoint}. Move this attachment to a ${response.event} output on ${owner(service2.authoredEndpoint)} so the callee can reply.`
    );
  }
  const senderMembers = new Set(senders.map((arm) => owner(arm.authoredEndpoint)));
  const receiverMembers = new Set(receivers.map((arm) => owner(arm.authoredEndpoint)));
  const missingReturns = senders.filter((arm) => !receiverMembers.has(owner(arm.authoredEndpoint)));
  const strayReturns = receivers.filter((arm) => !senderMembers.has(owner(arm.authoredEndpoint)));
  if (missingReturns.length === 1 && strayReturns.length === 1) {
    const [sender] = missingReturns;
    const [returning] = strayReturns;
    report(
      `${returning.path}.endpoint`,
      `${name}.${returning.role} returns to ${returning.authoredEndpoint}, but ${sender.authoredEndpoint} makes the unpaired call. Move this attachment to a ${returning.event} input on ${owner(sender.authoredEndpoint)} so the reply reaches its caller.`
    );
    return;
  }
  for (const arm of strayReturns) {
    const role2 = roleFor("request", "input");
    report(
      `${arm.path}.endpoint`,
      `${name}.${arm.role} returns to ${arm.authoredEndpoint}, whose member has no request attachment. Move this reply to a member that calls through ${name}.${role2.id}, or attach a request output from ${owner(arm.authoredEndpoint)}.`
    );
  }
  if (!senders.length && !receivers.length) {
    const role2 = roleFor("request", "input");
    missing(role2, `to a caller\u2019s output port carrying ${role2.event}.`);
  }
  for (const arm of missingReturns) {
    const role2 = roleFor("reply", "output");
    missing(role2, `to a ${role2.event} input on ${owner(arm.authoredEndpoint)} so the reply returns to the member calling from ${arm.authoredEndpoint}.`);
  }
}
function readScope2(scope, members, types, path2, report) {
  const names = /* @__PURE__ */ new Set([...members.keys(), ...scope.connections.map((connection) => connection.id)]);
  const outputs = new Set(scope.connections.map((connection) => connection.from));
  const list = [];
  const authored = scope.connectorInstances === void 0 ? [] : scope.connectorInstances;
  for (const [record2, item] of records2(authored, `${path2}connectorInstances`, report)) {
    const { id: name, type: typeId, attachments, settings } = record2;
    if (!id(name) || names.has(name)) {
      report(`${item}.id`, "Choose a connector instance identifier unused in this scope.");
      continue;
    }
    names.add(name);
    const type = typeof typeId === "string" ? types.get(typeId) : void 0;
    if (!type) {
      report(`${item}.type`, "Choose a connector type declared in the library.");
      continue;
    }
    const protocol2 = namedConnectorProtocols[type.kind];
    const overrides = settings !== void 0 && checkSettings(settings, protocol2.defaults, `${item}.settings`, report) ? settings : void 0;
    const connector = {
      id: name,
      type: type.id,
      kind: type.kind,
      path: item,
      operations: protocol2.operations,
      attachments: readAttachments(attachments, type, members, { name, path: `${item}.attachments` }, report),
      settings: { ...protocol2.defaults, ...type.settings, ...overrides }
    };
    checkedCounts(connector, type.roles, report, false);
    for (const binding of connector.attachments) if (binding.direction === "input") claimOutput(outputs, binding, report);
    list.push(connector);
  }
  return list;
}
function claimOutput(outputs, binding, report) {
  if (outputs.has(binding.endpoint)) report(`${binding.path}.endpoint`, `${binding.authoredEndpoint} already sends through another connector. Choose a free output or detach its existing connection.`);
  outputs.add(binding.endpoint);
}
function expandConnectors(connectors, scope, expansion) {
  const key = scope.join("/");
  const primitive = new Map(Object.entries(expansion.sourceMap.instances).filter(([, origin]) => !origin.generated && origin.scope.join("/") === key).map(([expanded, origin]) => [origin.localId, expanded]));
  const nested = new Map(expansion.occurrences.filter((member) => member.scope.length === scope.length + 1 && member.scope.slice(0, -1).join("/") === key).map((member) => [member.scope.at(-1), member]));
  return connectors.map((connector) => ({
    ...connector,
    reference: [...scope, connector.id].join("/"),
    scope,
    attachments: connector.attachments.map((binding) => {
      const [member, port] = binding.authoredEndpoint.split(".");
      const endpoint = primitive.has(member) ? `${primitive.get(member)}.${port}` : nested.get(member)?.[binding.direction === "input" ? "outputs" : "inputs"].find((candidate) => candidate.id === port)?.address;
      return { ...binding, endpoint: endpoint ?? binding.authoredEndpoint };
    })
  }));
}
function compileNamedConnectors(model, expansion, forRun = false) {
  const issues = [];
  const report = (path2, message, details) => issues.push({ path: path2, message, ...details });
  const active = [];
  const templates = /* @__PURE__ */ new Map();
  if (model.connectorTypes === void 0 && model.connectorInstances === void 0 && !model.assemblyLibrary?.some((item) => item.connectorInstances !== void 0)) {
    return { active, issues };
  }
  const types = readTypes(model.connectorTypes, report);
  const members = signatures(model);
  const root = readScope2(model, members(model), types, "", report);
  for (const [index, definition] of (model.assemblyLibrary ?? []).entries()) {
    templates.set(definition.id, readScope2(definition, members(definition), types, `assemblyLibrary[${index}].`, report));
  }
  if (issues.length) return { active, issues };
  active.push(...expandConnectors(root, [], expansion));
  for (const occurrence of expansion.occurrences) {
    active.push(...expandConnectors(templates.get(occurrence.definition) ?? [], occurrence.scope, expansion));
  }
  if (active.length > 192) report("connectorInstances", "The expanded architecture can contain up to 192 named connectors.");
  if (active.reduce((count, connector) => count + connectorLegs(connector).length, 0) > 8192) {
    report("connectorInstances", "The expanded architecture can contain up to 8192 named connector delivery legs.");
  }
  const reservedOutputs = new Set(expansion.model.connections.map((connection) => connection.from));
  const typesById = new Map(expansion.model.types.map((type) => [type.id, type]));
  const actors = new Map(expansion.model.instances.map((instance) => [instance.id, typesById.get(instance.type)]));
  for (const connector of active) {
    if (forRun) checkedCounts(connector, types.get(connector.type).roles, report, true);
    for (const binding of connector.attachments) {
      const [member, port] = binding.endpoint.split(".");
      const type = actors.get(member);
      if (binding.direction === "input") {
        claimOutput(reservedOutputs, binding, report);
        if (type?.routes?.some((route2) => route2.output === port)) report(`${binding.path}.endpoint`, "Remove the separate routing attachment from this output.");
      } else if (forRun && type && !type.handlers.some((handler) => handler.input === port)) {
        const occurrence = expansion.sourceMap.instances[member].reference;
        issues.push(missingHandlerIssue(`${binding.path}.endpoint`, `${occurrence}.${port}`, type.id, port, binding.event));
      }
    }
  }
  reportBlockingCycles(active, expansion.model.connections, report);
  return { active, issues };
}
function connectorCall(connector) {
  const { attachments } = connector;
  const callee = attachments.find((binding) => binding.phase === "request" && binding.direction === "output");
  const response = attachments.find((binding) => binding.phase === "reply" && binding.direction === "input");
  if (!callee || !response || owner(callee.authoredEndpoint) !== owner(response.authoredEndpoint)) return void 0;
  const returns = new Map(attachments.filter((binding) => binding.phase === "reply" && binding.direction === "output").map((binding) => [owner(binding.authoredEndpoint), binding]));
  const callers = attachments.filter((binding) => binding.phase === "request" && binding.direction === "input").flatMap((request) => {
    const returning = returns.get(owner(request.authoredEndpoint));
    return returning ? [{ request, returning }] : [];
  });
  return { callee, response, callers };
}
function connectorLegs(connector) {
  if (connector.operations.includes("open-call")) {
    const call2 = connectorCall(connector);
    return call2?.callers.flatMap(({ request, returning }) => [{ from: request, to: call2.callee }, { from: call2.response, to: returning }]) ?? [];
  }
  const receivers = connector.attachments.filter((binding) => binding.direction === "output");
  return connector.attachments.filter((binding) => binding.direction === "input").flatMap((from) => receivers.map((to) => ({ from, to })));
}
function reportBlockingCycles(connectors, legacy, report) {
  const outgoing = /* @__PURE__ */ new Map();
  const add = (from, to) => {
    const edges = outgoing.get(owner(from)) ?? /* @__PURE__ */ new Set();
    edges.add(owner(to));
    outgoing.set(owner(from), edges);
  };
  for (const link of legacy) if (link.mode === "call") add(link.from, link.to);
  for (const connector of connectors) {
    if (!connector.settings.blocking) continue;
    const call2 = connectorCall(connector);
    for (const { request } of call2?.callers ?? []) add(request.endpoint, call2.callee.endpoint);
  }
  for (const connector of connectors) {
    if (!connector.settings.blocking) continue;
    const call2 = connectorCall(connector);
    for (const { request } of call2?.callers ?? []) {
      const visited = /* @__PURE__ */ new Set();
      const queue = [owner(call2.callee.endpoint)];
      while (queue.length) {
        const member = queue.pop();
        if (member === owner(request.endpoint)) {
          report(`${connector.path}.attachments`, "Blocking calls contain a cycle. Make a call nonblocking or change its endpoints.");
          break;
        }
        if (!visited.has(member)) queue.push(...outgoing.get(member) ?? []);
        visited.add(member);
      }
    }
  }
}

// js/architecture-studio/tactic-applications.ts
var identifier2 = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
function fail2(path2, message) {
  throw new TacticApplicationError([{ path: path2, message }]);
}
function bindMember(expansion, kind2, reference, path2, mode) {
  const label = kind2 === "instances" ? "instance" : "connection";
  if (typeof reference !== "string") fail2(path2, `Enter an ${label} identifier or occurrence reference.`);
  const origins = expansion.sourceMap[kind2];
  const stable = Object.entries(origins).find(([, source]) => source.reference === reference);
  if (stable) return { id: stable[0], origin: stable[1] };
  if (mode === "author" && Object.hasOwn(origins, reference)) {
    return { id: reference, origin: origins[reference] };
  }
  return fail2(path2, `The ${label} reference ${reference} is unavailable. Choose an existing occurrence member.`);
}
function bindOutput(expansion, reference, mode) {
  const [owner2, port, extra] = typeof reference === "string" ? reference.split(".") : [];
  if (!owner2 || !port || extra !== void 0) fail2("branchCompletion", "Choose an output as member.port or occurrence.port.");
  const occurrence = expansion.occurrences.find((candidate) => candidate.id === owner2);
  if (occurrence) {
    const output = occurrence.outputs.find((candidate) => candidate.id === port);
    if (!output) fail2("branchCompletion", `The output reference ${reference} is unavailable on this occurrence.`);
    return { reference, address: output.address };
  }
  const member = bindMember(expansion, "instances", owner2, "branchCompletion", mode);
  return { reference: `${member.origin.reference}.${port}`, address: `${member.id}.${port}` };
}
function resolveReplicas(expansion, source, request, applicationId) {
  if (!Array.isArray(request.replicas) || !request.replicas.length) fail2("replicas", "Name at least one new replica and its existing host.");
  const { scope } = source.origin;
  const scopeKey = scope.join("/");
  const localNames = /* @__PURE__ */ new Set([
    ...Object.values(expansion.sourceMap.instances).filter((origin) => origin.scope.join("/") === scopeKey).map((origin) => origin.localId),
    ...expansion.occurrences.filter((occurrence) => occurrence.scope.slice(0, -1).join("/") === scopeKey).map((occurrence) => occurrence.scope.at(-1))
  ]);
  const allocated = new Set(expansion.model.instances.map((instance) => instance.id));
  return request.replicas.map((replica, index) => {
    if (!replica || typeof replica.id !== "string" || !identifier2.test(replica.id) || localNames.has(replica.id)) {
      fail2(`replicas[${index}].id`, "Choose an unused replica name in the template\u2019s occurrence.");
    }
    localNames.add(replica.id);
    return { ...replica, id: allocateMemberId(scope, replica.id, allocated), streamId: `@${applicationId}/${replica.id}` };
  });
}
function bindRequest(expansion, request, applicationId, mode) {
  if (!request || typeof request.id !== "string" || !Object.hasOwn(tacticDefinitions, request.id)) {
    fail2("id", "Choose a known tactic.");
  }
  const member = (kind2, path2, reference) => bindMember(expansion, kind2, reference, path2, mode);
  switch (request.id) {
    case "increase-waiting-capacity": {
      const source = member("instances", "instanceId", request.instanceId);
      return { recorded: { ...request, instanceId: source.origin.reference }, resolved: { ...request, instanceId: source.id } };
    }
    case "replicate-and-distribute": {
      const source = member("instances", "instanceId", request.instanceId);
      const ingress = member("connections", "ingressConnectionId", request.ingressConnectionId);
      const replicas = resolveReplicas(expansion, source, request, applicationId);
      return {
        recorded: { ...request, instanceId: source.origin.reference, ingressConnectionId: ingress.origin.reference },
        resolved: { ...request, instanceId: source.id, ingressConnectionId: ingress.id, replicas }
      };
    }
    case "decouple-blocking": {
      const connection = member("connections", "connectionId", request.connectionId);
      const output = bindOutput(expansion, request.branchCompletion, mode);
      return {
        recorded: { ...request, connectionId: connection.origin.reference, branchCompletion: output.reference },
        resolved: { ...request, connectionId: connection.id, branchCompletion: output.address }
      };
    }
  }
}
function recordGeneratedMembers(expansion, application, resolved, plan, path2) {
  const { request } = application;
  if (request.id !== "replicate-and-distribute" || resolved.id !== "replicate-and-distribute") return expansion.sourceMap;
  const sourceMap = {
    ...expansion.sourceMap,
    instances: Object.assign(/* @__PURE__ */ Object.create(null), expansion.sourceMap.instances),
    connections: Object.assign(/* @__PURE__ */ Object.create(null), expansion.sourceMap.connections)
  };
  const names = new Map(resolved.replicas.map(({ id: id2 }, index) => [id2, request.replicas[index].id]));
  const stem = `@${application.id}`;
  const sameScope = (source, target) => source.scope.join("/") === target.scope.join("/");
  const changedEndpoint = (endpoint, publicEndpoint, copy, replica, replicaId) => {
    const [owner2, port] = endpoint.split(".");
    return owner2 === replicaId && sameScope(copy, replica) ? `${replica.localId}.${port}` : publicEndpoint;
  };
  for (const edit of plan.edits) {
    if (!edit.copiedFrom) continue;
    const { sourceId, replicaId } = edit.copiedFrom;
    const localId = names.get(replicaId);
    const generated = { applicationId: application.id, sourceId };
    if (edit.collection === "instances") {
      const source = sourceMap.instances[sourceId];
      sourceMap.instances[edit.id] = { scope: source.scope, path: path2, localId, reference: `${stem}/${localId}`, generated };
    } else if (edit.collection === "connections") {
      const source = sourceMap.connections[sourceId];
      const replica = sourceMap.instances[replicaId];
      const reference = `${stem}/${localId}/${source.reference}`;
      const link = edit.after;
      sourceMap.connections[edit.id] = {
        scope: source.scope,
        path: path2,
        localId: reference,
        reference,
        generated,
        from: changedEndpoint(link.from, source.from, source, replica, replicaId),
        to: changedEndpoint(link.to, source.to, source, replica, replicaId)
      };
    }
  }
  return sourceMap;
}
function planWithBindings(authored, expansion, request) {
  const bindings = /* @__PURE__ */ new Map();
  if (request?.id === "replicate-and-distribute" && authored.connectorTypes?.length) {
    for (const connector of compileNamedConnectors(authored, expansion, false).active) {
      for (const attachment of connector.attachments) bindings.set(attachment.endpoint.split(".")[0], connector.reference);
    }
  }
  return planTactic(expansion.model, request, bindings);
}
function applyRequest(authored, expansion, application, path2, mode) {
  const { recorded, resolved } = bindRequest(expansion, application.request, application.id, mode);
  const canonical = { id: application.id, request: recorded };
  const plan = planWithBindings(authored, expansion, resolved);
  const sourceMap = recordGeneratedMembers(expansion, canonical, resolved, plan, path2);
  return { canonical, plan, sourceMap };
}
function elaborateDesign(model) {
  const { tacticApplications, ...base } = model;
  const expansion = elaborateAssemblies(tacticApplications === void 0 ? model : base);
  let effective = { ...expansion, applications: [] };
  if (tacticApplications === void 0) return effective;
  if (!Array.isArray(tacticApplications)) fail2("tacticApplications", "Enter a list of tactic applications.");
  if (tacticApplications.length) {
    const issues = validateModel(effective.model);
    if (issues.length) throw new TacticApplicationError(issues);
  }
  const ids = /* @__PURE__ */ new Set();
  for (const [index, application] of tacticApplications.entries()) {
    const path2 = `tacticApplications[${index}]`;
    if (!application || typeof application.id !== "string" || !identifier2.test(application.id) || ids.has(application.id)) {
      fail2(`${path2}.id`, "Use a unique identifier for this tactic application.");
    }
    ids.add(application.id);
    try {
      const { canonical, plan, sourceMap } = applyRequest(model, effective, application, path2, "replay");
      effective = { ...effective, model: plan.after, sourceMap, applications: [...effective.applications, { ...canonical, edits: plan.edits }] };
    } catch (error) {
      if (!(error instanceof TacticApplicationError)) throw error;
      throw new TacticApplicationError(error.issues.map((issue) => ({ path: `${path2}.request.${issue.path}`, message: issue.message })));
    }
  }
  return effective;
}
function planAuthoredTactic(model, expansion, request) {
  if (model.assemblyLibrary === void 0 && model.assemblies === void 0 && model.tacticApplications === void 0) {
    const plan2 = planWithBindings(model, expansion, request);
    return snapshot({ ...plan2, execution: { before: plan2.before, after: plan2.after } });
  }
  const used = new Set(expansion.applications.map((application) => application.id));
  let number = 1;
  while (used.has(`tactic-${number}`)) number += 1;
  const id2 = `tactic-${number}`;
  const { canonical, plan } = applyRequest(model, expansion, { id: id2, request }, `tacticApplications[${expansion.applications.length}]`, "author");
  const before = copyModel(model);
  const after = copyModel({ ...model, tacticApplications: [...model.tacticApplications ?? [], canonical] });
  return snapshot({ ...plan, before, after, execution: { before: plan.before, after: plan.after }, applicationId: id2 });
}

// js/architecture-studio/style-profiles.ts
var one = { minimum: 1 };
var optional = { minimum: 0 };
var several = { minimum: 2 };
var oneStore = { minimum: 1, maximum: 1 };
var channel = { minimum: 1, connectorMember: true };
var calls = ["call", "call-return"];
var messages = ["queue", "message-queue", "competing-queue"];
var notifications = ["publish-subscribe", "broadcast"];
var flow = [...messages, ...notifications, "dispatch", "pipe", "correlated-join"];
var transfers = [...calls, ...flow];
var route = (from, to, modes = transfers) => ({ from, to, modes });
var allow = (...routes) => ({ id: "permitted-bindings", kind: "allow-routes", routes });
var needs = (binding, owner2, distinctNeighbors = 1) => ({
  id: `${binding.from}-${binding.to}-${owner2}`,
  kind: "require-binding",
  route: binding,
  owner: owner2,
  distinctNeighbors
});
var both = (binding) => [needs(binding, "source"), needs(binding, "destination")];
var path = (from, to, owner2) => ({
  id: `path-${from}-${to}-${owner2}`,
  kind: "require-path",
  from,
  to,
  owner: owner2
});
var memory = (role2) => ({
  id: "read-and-update",
  kind: "handler-pair",
  role: role2,
  first: { assignsState: true },
  second: { guarded: true, emits: true },
  inputs: "different",
  explanation: "Provide an operation that stores a state value and a separate read operation whose output depends on state."
});
var factUpdates = (role2) => ({
  id: "state-triggered-facts",
  kind: "handler-pair",
  role: role2,
  first: { assignsState: true },
  second: { guarded: true, emits: true },
  inputs: "different",
  explanation: "Store a fact and let a separate input emit an event under a guard on the stored state."
});
var profile = (label, description, roles, rules) => ({ version: 1, label, description, roles, rules, references: [] });
var batchInput = route("producer", "gate", flow);
var batchOutput = route("gate", "consumer", flow);
var starts = route("fork", "branch", ["broadcast", "queue"]);
var collected = route("branch", "join", ["correlated-join"]);
var released = route("join", "sink", ["correlated-join"]);
var controlLoop = [route("sensor", "controller"), route("controller", "actuator"), route("actuator", "plant"), route("plant", "sensor")];
var enqueue = route("producer", "queue", messages);
var dequeue = route("queue", "consumer", messages);
var announces = route("announcer", "handler", notifications);
var changes = route("store", "rule", notifications);
var call = route("caller", "callee", calls);
var serves = route("client", "server", calls);
var subroutine = { ...route("main", "subroutine", calls), blocking: true };
var nestedCall = { ...route("subroutine", "subroutine", calls), blocking: true };
var methods = route("client", "object", calls);
var components = route("component", "component");
var peers = route("peer", "peer");
var lookup = route("client", "registry", calls);
var invocation = route("client", "provider", calls);
var layers = ["presentation", "application", "data"];
var layerUse = [route("presentation", "application"), route("application", "data")];
var layerRoles = { presentation: one, application: one, data: one };
var layeredRules = [
  allow(...layers.map((level) => route(level, level)), ...layerUse),
  path("presentation", "application", "source"),
  path("application", "data", "source"),
  path("presentation", "data", "destination")
];
var write = route("writer", "store");
var read = route("reader", "store");
var storageRoles = { writer: optional, reader: optional, store: oneStore };
var accessRules = [
  allow(write, read, route("store", "writer"), route("store", "reader")),
  needs(write, "source"),
  needs(read, "source"),
  memory("store")
];
var post = route("knowledgeSource", "board");
var notify = route("board", "knowledgeSource", notifications);
var update = route("controller", "model");
var refresh = route("model", "view", notifications);
var service = route("gateway", "service");
var brokerSubmission = route("client", "broker");
var brokerInvocation = route("broker", "service");
var sample = route("sensor", "edge");
var uplink = route("edge", "cloud");
var additionalStyleProfiles = {
  "batch-sequential": profile(
    "Batch sequential",
    "This finite-batch model collects successive records on one input. A later state releases a completed batch to the next stage.",
    { producer: optional, gate: one, consumer: one },
    [
      allow(batchInput, batchOutput),
      needs(batchInput, "source"),
      ...both(batchOutput),
      {
        id: "collect-before-release",
        kind: "handler-pair",
        role: "gate",
        inputs: "same",
        differentGuardStates: true,
        first: { guarded: true, assignsState: true, emits: false },
        second: { guarded: true, emits: true },
        explanation: "The same input must be able to collect without emitting in one state and emit the batch in a different state."
      }
    ]
  ),
  workflow: profile(
    "Workflow",
    "Every task in this workflow is on a directed dataflow path from an input to a result. Branches, joins and intermediate tasks can be composed.",
    { source: one, step: { ...one, connectorMember: true }, sink: one },
    [
      allow(route("source", "step", flow), route("step", "step", flow), route("step", "sink", flow)),
      path("source", "step", "destination"),
      path("step", "sink", "source"),
      path("source", "sink", "destination")
    ]
  ),
  "fork-join": profile(
    "Fork and join",
    "One fork output fans out to at least two distinct branches. The executable join waits for every bound branch of the same original request before it releases a result.",
    { fork: one, branch: several, join: channel, sink: one },
    [
      allow(starts, collected, released),
      { id: "same-emission", kind: "require-binding", route: starts, owner: "source", distinctNeighbors: 2, sameOutput: true },
      needs(starts, "destination"),
      needs(collected, "source"),
      needs(collected, "destination", 2),
      ...both(released)
    ]
  ),
  "process-control": profile(
    "Process control",
    "Measurements flow to a controller, commands reach an actuator, and the plant feeds the next sensor reading. The model checks this feedback structure.",
    { sensor: one, controller: one, actuator: one, plant: one },
    [allow(...controlLoop, route("sensor", "plant")), ...controlLoop.flatMap(both)]
  ),
  "asynchronous-messaging": profile(
    "Asynchronous messaging",
    "Producers offer messages through a queue that supplies consumers. Inspect its capacity, overflow behavior and receiver policy.",
    { producer: one, queue: channel, consumer: one },
    [
      allow(enqueue, dequeue),
      ...both(enqueue),
      ...both(dequeue)
    ]
  ),
  "implicit-invocation": profile(
    "Implicit invocation",
    "An event channel determines which bound handlers receive announcements. This profile checks the notification slice of an application.",
    { announcer: one, handler: one },
    [allow(announces, route("handler", "announcer", calls)), ...both(announces)]
  ),
  "data-triggered": profile(
    "Data-triggered",
    "State changes in a store announce events to rules. Rules can write derived facts back to the store.",
    { store: oneStore, rule: one },
    [
      allow(changes, route("rule", "store")),
      ...both(changes),
      factUpdates("store")
    ]
  ),
  "call-return": profile(
    "Call\u2013return",
    "Calls reach a callee through a blocking terminal handoff or a correlated request/reply protocol. A named protocol declares its continuation and timing.",
    { caller: one, callee: one },
    [allow(call), ...both(call)]
  ),
  "client-server": profile(
    "Client\u2013server",
    "Clients initiate service requests. Servers expose the service endpoints; a matched reply can use the return roles of the same connector.",
    { client: one, server: one },
    [allow(serves), ...both(serves)]
  ),
  "main-subroutine": profile(
    "Main program and subroutines",
    "A main program enters a synchronous call hierarchy. A subroutine may call a lower subroutine. This profile checks the acyclic variant.",
    { main: one, subroutine: one },
    [
      allow(subroutine, nestedCall),
      needs(subroutine, "source"),
      path("main", "subroutine", "destination"),
      { id: "call-hierarchy", kind: "acyclic" }
    ]
  ),
  "object-oriented": profile(
    "Object / abstract data type",
    "A client uses typed methods of an object. This mutable-object profile checks for an encapsulated state-changing operation and a separate state-sensitive query.",
    { client: one, object: one },
    [
      allow(methods, route("object", "object", calls)),
      needs(methods, "source"),
      path("client", "object", "destination"),
      memory("object")
    ]
  ),
  "component-based": profile(
    "Component-based assembly",
    "Typed runtime members, including reusable composite occurrences, participate in explicit connector bindings. Each selected member has a collaborator.",
    { component: several },
    [allow(components), needs(components, "either")]
  ),
  "peer-to-peer": profile(
    "Peer-to-peer",
    "A peer both initiates communication with and accepts communication from a different peer. The profile permits different incoming and outgoing neighbors.",
    { peer: several },
    [allow(peers), ...both(peers)]
  ),
  "service-oriented": profile(
    "Service-oriented",
    "Clients invoke a provider service. A registry, when assigned, exposes a separate lookup interaction and can receive provider registrations.",
    { client: one, registry: optional, provider: one },
    [
      allow(lookup, invocation, route("provider", "registry", calls)),
      needs(lookup, "destination"),
      ...both(invocation)
    ]
  ),
  layered: profile(
    "Strict layers \xB7 runtime projection",
    "Modeled service use crosses only adjacent lower groups. To check static module dependencies independently, open Analysis \u2192 Architecture review and choose Static module.",
    layerRoles,
    layeredRules
  ),
  "n-tier": profile(
    "N-tier \xB7 logical three-tier model",
    "Presentation, application and data processing are runtime responsibilities. Each group can contain multiple members. Requests cross adjacent tiers, which may share a device.",
    layerRoles,
    layeredRules
  ),
  "physical-tiers": profile(
    "Three physically separate tiers",
    "This deployed three-tier variant groups presentation, application and data processing. Requests follow adjacent tiers and their execution hosts are disjoint.",
    layerRoles,
    [
      ...layeredRules,
      { id: "deployed-tiers", kind: "host-placement", roles: layers, relation: "separate-roles" }
    ]
  ),
  repository: profile(
    "Shared repository",
    "A central resource stores a value and returns results through a separate state-sensitive read operation. Workloads may be the external reader or writer.",
    storageRoles,
    accessRules
  ),
  blackboard: profile(
    "Blackboard",
    "Independent knowledge sources contribute to a common board and receive notifications from it. Queries and updates use the shared board boundary.",
    { board: oneStore, knowledgeSource: several },
    [
      allow(post, notify),
      ...both(post),
      ...both(notify),
      factUpdates("board")
    ]
  ),
  "shared-variables": profile(
    "Shared variables",
    "This single-device abstraction represents a shared variable with separate stateful read and write operations. Host co-location is the model\u2019s shared address-space assumption.",
    storageRoles,
    [
      ...accessRules,
      { id: "shared-address-space", kind: "host-placement", roles: ["writer", "reader", "store"], relation: "together" }
    ]
  ),
  "model-view-controller": profile(
    "Model\u2013View\u2013Controller",
    "The controller updates the model and each view receives a model-change notification. A view may query the model. The event channel controls notification delivery.",
    { model: one, view: one, controller: one },
    [
      allow(update, refresh, route("view", "model", calls), route("view", "controller")),
      ...both(update),
      ...both(refresh)
    ]
  ),
  microservice: profile(
    "Microservices",
    "A gateway reaches at least two different service types. Services can call peers and share a downstream data dependency. The profile checks modeled boundaries and visits.",
    { gateway: one, service: several, store: optional },
    [
      allow(service, route("service", "service"), route("service", "store")),
      needs(service, "source"),
      path("gateway", "service", "destination"),
      { id: "service-types", kind: "distinct-types", role: "service", minimum: 2 }
    ]
  ),
  broker: profile(
    "Broker",
    "An intermediary receives client requests and forwards them to a service. A direct client-to-service path inside the claimed scope bypasses the broker.",
    { client: one, broker: one, service: one },
    [
      allow(brokerSubmission, brokerInvocation),
      ...both(brokerSubmission),
      ...both(brokerInvocation)
    ]
  ),
  "industrial-edge": profile(
    "Industrial edge",
    "Sensor data reaches an edge node before the cloud. The edge and cloud execute on separate devices. An optional local actuator receives commands from the edge.",
    { sensor: one, edge: one, cloud: one, actuator: optional },
    [
      allow(sample, uplink, route("edge", "actuator"), route("actuator", "sensor")),
      ...both(sample),
      ...both(uplink),
      { id: "edge-cloud-placement", kind: "host-placement", roles: ["edge", "cloud"], relation: "separate-roles" }
    ]
  )
};

// js/architecture-studio/style-constraints.ts
function edgeFields(edge) {
  return { connectorId: edge.connector.id, fromRole: edge.fromRole, toRole: edge.toRole };
}
function matches(edge, route2) {
  return edge.fromRole === route2.from && edge.toRole === route2.to && route2.modes.includes(edge.connector.mode) && (route2.blocking === void 0 || route2.blocking === edge.connector.blocking);
}
function edgesOnCycles(edges) {
  const adjacency = /* @__PURE__ */ new Map();
  for (const { source, destination } of edges) {
    const next = adjacency.get(source) ?? [];
    next.push(destination);
    adjacency.set(source, next);
  }
  return edges.filter(({ source, destination }) => {
    const pending = [destination];
    const seen = new Set(pending);
    for (const instance of pending) {
      if (instance === source) return true;
      for (const candidate of adjacency.get(instance) ?? []) {
        if (seen.has(candidate)) continue;
        seen.add(candidate);
        pending.push(candidate);
      }
    }
    return false;
  });
}
function matchesBehavior(type, rule) {
  const cases = type.handlers.flatMap((handler) => handler.outcomes.filter((outcome) => outcome.probability > 0).map((outcome) => ({
    input: handler.input,
    state: handler.state,
    guarded: handler.state !== void 0,
    assignsState: outcome.nextState !== void 0,
    emits: outcome.emit.length > 0
  })));
  const matching = (pattern) => cases.filter((item) => (pattern.guarded === void 0 || item.guarded === pattern.guarded) && (pattern.assignsState === void 0 || item.assignsState === pattern.assignsState) && (pattern.emits === void 0 || item.emits === pattern.emits));
  const second = matching(rule.second);
  return matching(rule.first).some((first) => second.some((item) => (rule.inputs === "same" ? first.input === item.input : first.input !== item.input) && (!rule.differentGuardStates || first.state !== item.state)));
}
function reachableMembers(start, edges, reverse) {
  const pending = [...start];
  const reached = new Set(start);
  for (const id2 of pending) {
    for (const edge of edges) {
      const source = reverse ? edge.destination : edge.source;
      const next = reverse ? edge.source : edge.destination;
      if (source !== id2 || reached.has(next)) continue;
      reached.add(next);
      pending.push(next);
    }
  }
  return reached;
}
function evaluateConstraints(profile2, { edges, members, inRole }, report) {
  for (const rule of profile2.rules) {
    switch (rule.kind) {
      case "allow-routes":
        for (const edge of edges) {
          if (rule.routes.some((route2) => matches(edge, route2))) continue;
          const message = `Connector ${edge.connector.id} uses ${edge.connector.mode} from ${edge.fromRole ?? "an unassigned role"} to ${edge.toRole ?? "an unassigned role"}. This binding violates ${rule.id}.`;
          report(rule.id, message, edgeFields(edge));
        }
        break;
      case "require-binding": {
        const ownerRole = rule.owner === "destination" ? rule.route.to : rule.route.from;
        const permitted = edges.filter((edge) => matches(edge, rule.route));
        const minimum = rule.distinctNeighbors ?? 1;
        for (const instanceId of inRole(ownerRole)) {
          const groups = /* @__PURE__ */ new Map();
          for (const edge of permitted) {
            if (edge.source === edge.destination) continue;
            const key = rule.sameOutput ? edge.sourceEndpoint : "";
            const neighbors = groups.get(key) ?? /* @__PURE__ */ new Set();
            if (rule.owner !== "destination" && edge.source === instanceId) neighbors.add(edge.destination);
            if (rule.owner !== "source" && edge.destination === instanceId) neighbors.add(edge.source);
            groups.set(key, neighbors);
          }
          if ([...groups.values()].some((neighbors) => neighbors.size >= minimum)) continue;
          const message = `Member ${instanceId} needs a permitted ${rule.route.from} to ${rule.route.to} binding${minimum > 1 ? ` with ${minimum} distinct neighbors` : ""}${rule.sameOutput ? " from one output" : ""} within the scope.`;
          report(rule.id, message, { instanceId, fromRole: rule.route.from, toRole: rule.route.to });
        }
        break;
      }
      case "require-path": {
        const back = rule.owner === "source";
        const reachable = reachableMembers(inRole(back ? rule.to : rule.from), edges, back);
        for (const instanceId of inRole(back ? rule.from : rule.to)) {
          if (!reachable.has(instanceId)) report(
            rule.id,
            `Member ${instanceId} needs a path from ${rule.from} to ${rule.to}.`,
            { instanceId, fromRole: rule.from, toRole: rule.to }
          );
        }
        break;
      }
      case "host-placement": {
        const occupied = /* @__PURE__ */ new Map();
        for (const role2 of rule.roles) {
          for (const instanceId of inRole(role2)) {
            for (const host of members.get(instanceId)?.hosts ?? []) {
              if (rule.relation === "together" && occupied.size && !occupied.has(host)) {
                report(rule.id, `${instanceId} uses ${host}. Place the shared-memory participants on one device.`, { instanceId });
              } else if (rule.relation === "separate-roles" && occupied.has(host) && occupied.get(host) !== role2) {
                report(rule.id, `${instanceId} shares ${host} with role ${occupied.get(host)}. Place role ${role2} on a separate device.`, { instanceId });
              }
              occupied.set(host, role2);
            }
          }
        }
        break;
      }
      case "distinct-types": {
        const classifiers = new Set(inRole(rule.role).flatMap((id2) => members.get(id2)?.classifier ?? []));
        if (classifiers.size < rule.minimum) report(rule.id, `Role ${rule.role} needs at least ${rule.minimum} different component types.`);
        break;
      }
      case "handler-pair":
        for (const instanceId of inRole(rule.role)) {
          const types = members.get(instanceId)?.types ?? [];
          if (![...types].some((type) => matchesBehavior(type, rule))) report(rule.id, `Check the behavior of ${instanceId}. ${rule.explanation}`, { instanceId });
        }
        break;
      case "acyclic":
        for (const edge of edgesOnCycles(edges)) {
          report(rule.id, `Connector ${edge.connector.id} participates in a cycle inside the selected scope.`, edgeFields(edge));
        }
    }
  }
}

// js/architecture-studio/design-rules-styles.ts
var pipe = (from, to) => ({ from, to, modes: ["queue", "pipe"] });
var submission = { from: "producer", to: "broker", modes: ["queue", "call", "message-queue", "call-return"] };
var delivery = { from: "broker", to: "worker", modes: ["queue", "dispatch", "call", "message-queue", "competing-queue", "call-return"] };
var publication = { from: "publisher", to: "channel", modes: ["queue", "publish-subscribe"] };
var subscription = { from: "channel", to: "subscriber", modes: ["queue", "publish-subscribe"] };
var styleProfiles = {
  "pipes-and-filters": {
    version: 1,
    label: "Pipes and filters",
    description: "Filter stages communicate over directed stream or queued bindings in an acyclic pipeline.",
    references: [],
    roles: { source: { minimum: 0 }, filter: { minimum: 1 }, sink: { minimum: 0 } },
    rules: [
      { id: "typed-pipe", kind: "allow-routes", routes: [pipe("source", "filter"), pipe("filter", "filter"), pipe("filter", "sink")] },
      { id: "no-feedback", kind: "acyclic" }
    ]
  },
  "brokered-worker": {
    version: 1,
    label: "Brokered worker",
    description: "Producers submit to an intermediary that delivers work to the worker pool.",
    references: [],
    roles: { producer: { minimum: 1 }, broker: { minimum: 1 }, worker: { minimum: 1 } },
    rules: [
      { id: "brokered-route", kind: "allow-routes", routes: [submission, delivery] },
      { id: "producer-submission", kind: "require-binding", route: submission, owner: "source" },
      { id: "broker-ingress", kind: "require-binding", route: submission, owner: "destination" },
      { id: "broker-delivery", kind: "require-binding", route: delivery, owner: "source" },
      { id: "worker-ingress", kind: "require-binding", route: delivery, owner: "destination" }
    ]
  },
  "publish-subscribe": {
    version: 1,
    label: "Publish\u2013subscribe",
    description: "Publishers submit to a channel. Subscriptions determine the receiving handlers.",
    references: [],
    roles: { publisher: { minimum: 1 }, channel: { minimum: 1, connectorMember: true }, subscriber: { minimum: 1 } },
    rules: [
      { id: "channel-bindings", kind: "allow-routes", routes: [publication, subscription] },
      { id: "publisher-output", kind: "require-binding", route: publication, owner: "source" },
      { id: "channel-publication", kind: "require-binding", route: publication, owner: "destination" },
      { id: "channel-fan-out", kind: "require-binding", route: subscription, owner: "source" },
      { id: "independent-subscription", kind: "require-binding", route: subscription, owner: "destination" }
    ]
  },
  ...additionalStyleProfiles
};
function memberDetails(expansion, graph, scope) {
  const depth = scope ? scope.split("/").length : 0;
  const types = new Map(expansion.model.types.map((type) => [type.id, type]));
  const classifiers = new Map(graph.instances.map((instance) => [instance.id, `component:${instance.type}`]));
  for (const assembly of graph.assemblies ?? []) classifiers.set(assembly.id, `assembly:${assembly.definition}`);
  const members = /* @__PURE__ */ new Map();
  for (const instance of expansion.model.instances) {
    const origin = expansion.sourceMap.instances[instance.id];
    if (origin.scope.length < depth || origin.scope.slice(0, depth).join("/") !== scope) continue;
    const id2 = origin.scope[depth] ?? origin.localId;
    const original = origin.generated ? expansion.sourceMap.instances[origin.generated.sourceId]?.localId : void 0;
    const classifier = classifiers.get(id2) ?? (original && classifiers.get(original)) ?? `component:${instance.type}`;
    const member = members.get(id2) ?? { classifier, hosts: /* @__PURE__ */ new Set(), types: /* @__PURE__ */ new Set() };
    member.hosts.add(instance.host);
    member.types.add(types.get(instance.type));
    members.set(id2, member);
  }
  return members;
}
function authoredScope(model, occurrencePath) {
  if (occurrencePath === void 0) return model;
  const definitions = new Map(model.assemblyLibrary?.map((definition) => [definition.id, definition]));
  let scope = model;
  for (const name of occurrencePath.split("/")) {
    const occurrence = scope?.assemblies?.find((candidate) => candidate.id === name);
    if (!occurrence) return void 0;
    scope = definitions.get(occurrence.definition);
  }
  return scope;
}
function namedBindings(connector, exposeRoles) {
  const owner2 = (endpoint) => endpoint.split(".")[0];
  const binding = (sourceEndpoint, destination) => ({
    connector: { id: connector.id, mode: connector.kind, blocking: connector.settings.blocking === true },
    sourceEndpoint,
    source: owner2(sourceEndpoint),
    destination
  });
  if (exposeRoles) {
    return connector.attachments.map(({ authoredEndpoint, direction: direction2, role: role2 }) => direction2 === "input" ? binding(authoredEndpoint, connector.id) : binding(`${connector.id}.${role2}`, owner2(authoredEndpoint)));
  }
  return connectorLegs(connector).filter(({ from }) => from.phase !== "reply").map(({ from, to }) => binding(from.authoredEndpoint, owner2(to.authoredEndpoint)));
}
function evaluateStyleClaim(model, claim, expanded) {
  const diagnostics = [];
  const report = (ruleId, message, fields = {}) => {
    diagnostics.push({ claimId: claim.id, profile: claim.profile, ruleId, message, ...fields });
  };
  if (!Object.hasOwn(styleProfiles, claim.profile)) {
    report("profile", "Choose a known style profile.");
    return diagnostics;
  }
  const profile2 = styleProfiles[claim.profile];
  if (claim.version !== void 0 && claim.version !== profile2.version) {
    report("profile-version", `Use version ${profile2.version} of ${claim.profile}.`);
    return diagnostics;
  }
  let effective;
  try {
    effective = expanded ?? elaborateDesign(model);
  } catch (error) {
    if (!(error instanceof AssemblyModelError || error instanceof TacticApplicationError)) throw error;
    for (const issue of error.issues) report("model-validation", issue.message, { path: issue.path });
    return diagnostics;
  }
  const modelIssues = expanded ? [] : validateModel(effective.model);
  if (modelIssues.length) {
    for (const issue of modelIssues) report("model-validation", issue.message, { path: issue.path });
    return diagnostics;
  }
  const graph = authoredScope(model, claim.inAssembly);
  if (!graph) {
    report("assembly-scope", `Choose an existing assembly occurrence. ${claim.inAssembly} is unavailable.`, { path: "inAssembly" });
    return diagnostics;
  }
  const scopeKey = claim.inAssembly ?? "";
  const compiled = effective.namedConnectors === void 0 ? compileNamedConnectors(model, effective) : void 0;
  if (compiled?.issues.length) {
    for (const issue of compiled.issues) report("model-validation", issue.message, { path: issue.path });
    return diagnostics;
  }
  const named2 = (effective.namedConnectors ?? compiled.active).filter((connector) => connector.scope.join("/") === scopeKey);
  const localCopies = Object.values(effective.sourceMap.instances).filter((source) => source.generated && source.scope.join("/") === scopeKey);
  const known = new Set([...graph.instances, ...graph.assemblies ?? []].map((instance) => instance.id));
  const connectorMembers = new Set(Object.entries(claim.roles).flatMap(([role2, ids]) => profile2.roles[role2]?.connectorMember ? ids : []));
  for (const connector of named2) if (connectorMembers.has(connector.id)) known.add(connector.id);
  for (const replica of localCopies) known.add(replica.localId);
  const scope = claim.scope && "instances" in claim.scope ? claim.scope.instances : claim.scope;
  const boundary = claim.scope && "instances" in claim.scope ? claim.scope.boundary : "open";
  const roleOf = /* @__PURE__ */ new Map();
  for (const [role2, instances] of Object.entries(claim.roles)) {
    if (!Object.hasOwn(profile2.roles, role2)) {
      report("known-role", `Role ${role2} is unavailable in the selected profile.`);
      continue;
    }
    for (const instanceId of instances) {
      if (!known.has(instanceId)) report("known-instance", `Role ${role2} names unknown instance ${instanceId}.`, { instanceId });
      else if (roleOf.has(instanceId)) report("one-role", `Instance ${instanceId} has more than one role assignment.`, { instanceId });
      else roleOf.set(instanceId, role2);
    }
  }
  const included = new Set(scope ?? roleOf.keys());
  for (const replica of localCopies) {
    const source = effective.sourceMap.instances[replica.generated.sourceId].localId;
    const inheritedRole = roleOf.get(source);
    if (!roleOf.has(replica.localId) && inheritedRole) roleOf.set(replica.localId, inheritedRole);
    if (included.has(source)) included.add(replica.localId);
  }
  for (const instanceId of included) {
    if (!known.has(instanceId)) report("scope-membership", `The scope names unknown instance ${instanceId}.`, { instanceId });
    else if (!roleOf.has(instanceId)) report("scope-role", `Assign a role to scoped instance ${instanceId}.`, { instanceId });
  }
  for (const [instanceId, role2] of roleOf) {
    if (!included.has(instanceId)) report("scope-membership", `Role ${role2} assigns ${instanceId} outside this scope.`, { instanceId });
  }
  for (const [role2, { minimum, maximum }] of Object.entries(profile2.roles)) {
    const numberInScope = [...included].filter((instanceId) => roleOf.get(instanceId) === role2).length;
    if (numberInScope < minimum) report("role-cardinality", `Assign at least ${minimum} scoped instance to role ${role2}.`);
    if (maximum !== void 0 && numberInScope > maximum) report("role-cardinality", `Assign at most ${maximum} scoped member to role ${role2}.`);
  }
  const bindings = named2.flatMap((connector) => namedBindings(connector, connectorMembers.has(connector.id)));
  for (const link of effective.model.connections) {
    const binding = effective.sourceMap.connections[link.id];
    if (binding.scope.join("/") !== scopeKey) continue;
    bindings.push({
      connector: { id: binding.localId, mode: link.mode, blocking: link.mode === "call" },
      sourceEndpoint: binding.from,
      source: binding.from.split(".")[0],
      destination: binding.to.split(".")[0]
    });
  }
  const edges = [];
  for (const binding of bindings) {
    const { source, destination } = binding;
    const edge = { ...binding, fromRole: roleOf.get(source), toRole: roleOf.get(destination) };
    if (included.has(source) && included.has(destination)) edges.push(edge);
    else if (boundary === "closed" && included.has(source) !== included.has(destination)) {
      report("scope-boundary", `Connector ${edge.connector.id} crosses the closed boundary.`, edgeFields(edge));
    }
  }
  const members = memberDetails(effective, graph, scopeKey);
  const inRole = (role2) => [...included].filter((id2) => roleOf.get(id2) === role2);
  evaluateConstraints(profile2, { edges, members, inRole }, report);
  return diagnostics;
}

// js/architecture-studio/event-queue.ts
var EventPriority = /* @__PURE__ */ ((EventPriority2) => {
  EventPriority2[EventPriority2["HostState"] = 0] = "HostState";
  EventPriority2[EventPriority2["ServiceFinish"] = 1] = "ServiceFinish";
  EventPriority2[EventPriority2["Terminal"] = 2] = "Terminal";
  EventPriority2[EventPriority2["Delivery"] = 3] = "Delivery";
  EventPriority2[EventPriority2["Timeout"] = 4] = "Timeout";
  return EventPriority2;
})(EventPriority || {});
function atOrBefore(value, boundary) {
  const rounding = Number.EPSILON * Math.max(Math.abs(value), Math.abs(boundary));
  return value <= boundary || value - boundary <= rounding;
}
function earlier(first, second) {
  const order = first.timeMs - second.timeMs || first.priority - second.priority || first.order - second.order;
  return order < 0;
}
var EventQueue = class {
  #heap = [];
  #nextOrder = 0;
  add(timeMs, priority, run) {
    const event = { timeMs, priority, run, order: this.#nextOrder++ };
    const heap = this.#heap;
    let position = heap.length;
    heap.push(event);
    while (position > 0) {
      const parent = Math.floor((position - 1) / 2);
      if (!earlier(event, heap[parent])) break;
      heap[position] = heap[parent];
      position = parent;
    }
    heap[position] = event;
  }
  next() {
    const heap = this.#heap;
    const earliest = heap[0];
    const last = heap.pop();
    if (!last || heap.length === 0) return earliest;
    let position = 0;
    let child = 1;
    while (child < heap.length) {
      const right = child + 1;
      if (right < heap.length && earlier(heap[right], heap[child])) child = right;
      if (!earlier(heap[child], last)) break;
      heap[position] = heap[child];
      position = child;
      child = 2 * position + 1;
    }
    heap[position] = last;
    return earliest;
  }
};

// js/architecture-studio/router.ts
function createLoadBalancerType(options) {
  const { id: id2, event, policy, telemetry = { kind: "live" }, durationMs = 0 } = options;
  return {
    id: id2,
    inputs: [{ id: "receive", event }],
    outputs: [{ id: "offer", event }],
    handlers: [{ input: "receive", outcomes: [{ probability: 1, durationMs, emit: ["offer"] }] }],
    routes: [{ output: "offer", policy: typeof policy === "string" ? policy : resolveRoutingPolicy(policy), telemetry: { ...telemetry } }]
  };
}
function elaborateType({ routes, ...type }) {
  return routes ? {
    ...type,
    routes: routes.map((route2) => ({
      ...route2,
      policy: resolveRoutingPolicy(route2.policy),
      telemetry: resolveRoutingTelemetry(route2.telemetry),
      ...route2.weights && { weights: { ...route2.weights } }
    }))
  } : type;
}
function elaborateArchitecture(model) {
  const types = model.types.map(elaborateType);
  const typeIndices = new Map(types.map((type, index) => [type.id, index]));
  const dispatches = /* @__PURE__ */ new Map();
  for (const [index, connection] of model.connections.entries()) {
    if (connection.mode !== "dispatch") continue;
    const group = dispatches.get(connection.from) ?? { first: index, links: [] };
    group.links.push(connection);
    dispatches.set(connection.from, group);
  }
  const controllers = [];
  const origins = [];
  for (const instance of model.instances) {
    const typeIndex = typeIndices.get(instance.type);
    const type = types[typeIndex];
    for (const port of type.outputs) {
      const output = `${instance.id}.${port.id}`;
      const dispatch = dispatches.get(output);
      if (dispatch === void 0) continue;
      const routeIndex = type.routes?.findIndex((attachment) => attachment.output === port.id) ?? -1;
      const route2 = type.routes?.[routeIndex];
      const original = model.types[typeIndex].routes?.[routeIndex];
      const id2 = `route:${output}`;
      const weights = Object.fromEntries(dispatch.links.flatMap((link) => {
        const weight = link.weight ?? route2?.weights?.[link.to];
        return weight === void 0 ? [] : [[link.to, weight]];
      }));
      controllers.push({
        id: id2,
        type: type.id,
        instance: instance.id,
        host: instance.host,
        output,
        definition: route2?.policy ?? resolveRoutingPolicy(),
        telemetry: route2?.telemetry ?? { ...legacyDispatchTelemetry },
        weights,
        implicit: route2 === void 0
      });
      origins.push([id2, {
        type: type.id,
        instance: instance.id,
        port: port.id,
        path: route2 ? `types[${typeIndex}].routes[${routeIndex}]` : `connections[${dispatch.first}]`,
        ...typeof original?.policy === "string" && { policyName: original.policy }
      }]);
    }
  }
  return { model: { ...model, types }, controllers, sourceMap: Object.fromEntries(origins) };
}

// js/architecture-studio/network-bindings.ts
function physicalPorts(model) {
  const types = new Map(model.types.map((type) => [type.id, type]));
  return new Map(model.instances.flatMap(({ id: id2, type, host }) => {
    const { inputs, outputs } = types.get(type);
    return [...inputs, ...outputs].map((port) => [`${id2}.${port.id}`, { host, event: port.event }]);
  }));
}
function physicalRoute(network, ports, from, to, control = false) {
  const source = ports.get(from);
  const target = ports.get(to);
  return network.route(source.host, target.host, control ? null : source.event);
}
function connectionControl(link, controller) {
  if (link.mode === "call") return "the blocking call\u2019s terminal acknowledgment";
  if (controller?.telemetry.kind === "sampled") return "sampled routing telemetry";
  if (controller?.definition.onSettle?.length) return "terminal routing feedback";
  return void 0;
}
function namedTransportLegs(connector) {
  const legs = connectorLegs(connector);
  if (!connector.operations.includes("open-call")) return legs;
  const call2 = connectorCall(connector);
  return call2 ? [...legs, ...call2.callers.map(({ request }) => ({
    from: call2.callee,
    to: request,
    control: "the call rejection notification"
  }))] : legs;
}
function networkPathIssues(network, model, named2, origins) {
  const ports = physicalPorts(model);
  const controllers = new Map(elaborateArchitecture(model).controllers.map((route2) => [route2.output, route2]));
  const issues = [];
  const check = (from, to, path2, control) => {
    if (physicalRoute(network, ports, from, to, Boolean(control)) !== null) return;
    const source = ports.get(from);
    const target = ports.get(to);
    issues.push({
      path: path2,
      networkRoute: { fromHost: source.host, toHost: target.host },
      message: `No physical network path carries ${control ?? source.event} from ${source.host} to ${target.host}. In Deployment, connect the Network output on ${source.host} to the Network input on ${target.host}, or change the placement.`
    });
  };
  for (const [index, link] of model.connections.entries()) {
    const path2 = origins?.[link.id]?.path ?? `connections[${index}]`;
    check(link.from, link.to, path2);
    const control = connectionControl(link, controllers.get(link.from));
    if (control) check(link.to, link.from, path2, control);
  }
  for (const connector of named2) {
    for (const { from, to, control } of namedTransportLegs(connector)) check(from.endpoint, to.endpoint, `${to.path}.endpoint`, control);
  }
  return issues;
}

// js/architecture-studio/reachability.ts
function join(graph, from, to, topic, via) {
  const destinations = graph.get(from) ?? [];
  destinations.push({ next: to, topic, via });
  graph.set(from, destinations);
}
function compileReachability(model, connectors, network) {
  const types = new Map(model.types.map((type) => [type.id, type]));
  const hosts = /* @__PURE__ */ new Map();
  const edges = /* @__PURE__ */ new Map();
  const joins = /* @__PURE__ */ new Map();
  const ports = physicalPorts(model);
  const route2 = (from, to) => physicalRoute(network, ports, from, to);
  const calls2 = connectors.flatMap((connector) => {
    if (!connector.operations.includes("open-call")) return [];
    const call2 = connectorCall(connector);
    return call2 ? [call2] : [];
  });
  const connect = (from, to, topic) => join(edges, from, to, topic);
  const transfer = (from, to, topic) => {
    const path2 = route2(from, to);
    if (path2) join(edges, from, to, topic, path2.map((hop) => hop.from));
  };
  for (const instance of model.instances) {
    const type = types.get(instance.type);
    const address = (port) => `${instance.id}.${port}`;
    for (const { id: id2 } of [...type.inputs, ...type.outputs]) hosts.set(address(id2), instance.host);
    for (const handler of type.handlers) {
      for (const outcome of handler.outcomes) {
        if (outcome.probability <= 0) continue;
        for (const output of outcome.emit) connect(address(handler.input), address(output));
        for (const timer of outcome.timers ?? []) connect(address(handler.input), address(timer.input));
      }
    }
  }
  for (const link of model.connections) transfer(link.from, link.to);
  for (const connector of connectors) {
    if (connector.operations.includes("open-call")) continue;
    const legs = connectorLegs(connector);
    if (connector.operations.includes("collect-branch")) {
      const paths = legs.map(({ from, to }) => route2(from.endpoint, to.endpoint));
      if (legs.length < 2 || paths.some((path2) => path2 === null)) continue;
      const gate = {
        branches: legs.map((leg) => leg.from.endpoint),
        next: legs[0].to.endpoint,
        via: paths.flatMap((path2) => path2.flatMap((hop) => [hop.from, hop.to]))
      };
      for (const branch of gate.branches) joins.set(branch, [...joins.get(branch) ?? [], gate]);
    } else {
      for (const { from, to } of legs) transfer(from.endpoint, to.endpoint, to.match);
    }
  }
  for (const call2 of calls2) {
    for (const { request } of call2.callers) transfer(request.endpoint, call2.callee.endpoint);
  }
  return (target, completion, isHostUp, topic) => {
    const replies = /* @__PURE__ */ new Map();
    function hasPath(start, finish) {
      const visited = /* @__PURE__ */ new Set([start]);
      const remaining = [start];
      while (remaining.length > 0) {
        const port = remaining.pop();
        const host = hosts.get(port);
        if (host === void 0 || !isHostUp(host)) continue;
        if (port === finish) return true;
        for (const gate of joins.get(port) ?? []) {
          if (visited.has(gate.next) || !gate.via.every(isHostUp)) continue;
          if (!gate.branches.every((branch) => visited.has(branch) && isHostUp(hosts.get(branch)))) continue;
          visited.add(gate.next);
          remaining.push(gate.next);
        }
        for (const { next, topic: subscription2, via } of [...edges.get(port) ?? [], ...replies.get(port) ?? []]) {
          if (visited.has(next) || subscription2 !== void 0 && subscription2 !== topic) continue;
          if (via && !via.every(isHostUp)) continue;
          visited.add(next);
          remaining.push(next);
        }
      }
      return false;
    }
    const pending = new Set(calls2);
    let changed = pending.size > 0;
    while (changed) {
      changed = false;
      for (const call2 of pending) {
        if (!hasPath(call2.callee.endpoint, call2.response.endpoint)) continue;
        pending.delete(call2);
        changed = true;
        for (const { request, returning } of call2.callers) {
          const canCarry = (from, to) => route2(from, to)?.every((hop) => isHostUp(hop.from) && isHostUp(hop.to));
          if (canCarry(request.endpoint, call2.callee.endpoint) && canCarry(call2.response.endpoint, returning.endpoint)) {
            join(replies, request.endpoint, returning.endpoint);
          }
        }
      }
    }
    return hasPath(target, completion);
  };
}

// js/architecture-studio/statistics.ts
var STUDENT_95 = [
  12.7062,
  4.3027,
  3.1824,
  2.7764,
  2.5706,
  2.4469,
  2.3646,
  2.306,
  2.2622,
  2.2281,
  2.201,
  2.1788,
  2.1604,
  2.1448,
  2.1314,
  2.1199,
  2.1098,
  2.1009,
  2.093,
  2.086,
  2.0796,
  2.0739,
  2.0687,
  2.0639,
  2.0595,
  2.0555,
  2.0518,
  2.0484,
  2.0452,
  2.0423
];
function criticalValue(degrees) {
  if (degrees <= STUDENT_95.length) return STUDENT_95[degrees - 1];
  const normal = 1.959964;
  return normal + (normal ** 3 + normal) / (4 * degrees) + (5 * normal ** 5 + 16 * normal ** 3 + 3 * normal) / (96 * degrees ** 2);
}
var probabilityBounds = { minimum: 0, maximum: 1 };
function withBounds(mean, halfWidth, bounds) {
  return {
    low: Math.max(bounds?.minimum ?? -Infinity, mean - halfWidth),
    high: Math.min(bounds?.maximum ?? Infinity, mean + halfWidth)
  };
}
var Samples = class {
  #count = 0;
  #mean = 0;
  #squareSum = 0;
  #min = Infinity;
  #max = -Infinity;
  #durations;
  constructor(options = {}) {
    this.#durations = options.quantiles ? [] : null;
  }
  add(value) {
    const delta = value - this.#mean;
    this.#count += 1;
    this.#mean += delta / this.#count;
    this.#squareSum += delta * (value - this.#mean);
    this.#min = Math.min(this.#min, value);
    this.#max = Math.max(this.#max, value);
    this.#durations?.push(value);
  }
  durations() {
    const n = this.#count;
    this.#durations?.sort((first, second) => first - second);
    return {
      n,
      minMs: n ? this.#min : null,
      maxMs: n ? this.#max : null,
      meanMs: n ? this.#mean : null,
      rangeMs: n ? this.#max - this.#min : null,
      jitterMs: n ? Math.sqrt(Math.max(0, this.#squareSum / n)) : null,
      p95Ms: this.#durations?.[Math.ceil(0.95 * n) - 1] ?? null
    };
  }
  /** Summarize the retained observations in equal-width bins, including the maximum in the last bin. */
  histogram(limit) {
    if (!this.#durations?.length) return [];
    const span = this.#max - this.#min;
    if (!span) return [{ minMs: this.#min, maxMs: this.#max, count: this.#count }];
    const size = Math.min(limit, this.#count);
    const boundary = (i) => this.#min + span * (i / size);
    const bins = Array.from({ length: size }, (_, i) => ({ minMs: boundary(i), maxMs: boundary(i + 1), count: 0 }));
    for (const duration2 of this.#durations) {
      const index = Math.min(size - 1, Math.floor((duration2 - this.#min) / span * size));
      bins[index].count += 1;
    }
    return bins;
  }
  interval(bounds) {
    const n = this.#count;
    const mean = n ? this.#mean : null;
    if (n < 2 || this.#squareSum <= 0) return { n, mean, low: null, high: null };
    const standardError = Math.sqrt(this.#squareSum / (n - 1) / n);
    const halfWidth = criticalValue(n - 1) * standardError;
    return { n, mean, ...withBounds(this.#mean, halfWidth, bounds) };
  }
};
var ReplicationRatio = class {
  #observations = [];
  add(numerator, denominator) {
    this.#observations.push({ numerator, denominator });
  }
  interval(bounds) {
    const n = this.#observations.length;
    const denominator = this.#observations.reduce((total, observation) => total + observation.denominator, 0);
    if (!denominator) return { n: 0, mean: null, low: null, high: null };
    const numerator = this.#observations.reduce((total, observation) => total + observation.numerator, 0);
    const mean = numerator / denominator;
    const residuals = this.#observations.map((observation) => observation.numerator - mean * observation.denominator);
    const availableRuns = this.#observations.filter((observation) => observation.denominator > 0).length;
    const residualSquares = residuals.reduce((total, residual) => total + residual ** 2, 0);
    if (availableRuns < 2 || residualSquares <= (Number.EPSILON * denominator) ** 2) {
      return { n, mean, low: null, high: null };
    }
    const standardError = Math.sqrt(residualSquares * n / (n - 1)) / denominator;
    return { n, mean, ...withBounds(mean, criticalValue(n - 1) * standardError, bounds) };
  }
};
function handlerStatistics(type, handler) {
  const outcomes = handler.outcomes.filter((outcome) => outcome.probability > 0);
  const weight = outcomes.reduce((sum, outcome) => sum + outcome.probability, 0);
  const meanMs = outcomes.reduce((sum, outcome) => sum + outcome.probability * outcome.durationMs, 0) / weight;
  const varianceMs2 = outcomes.reduce((sum, outcome) => {
    return sum + outcome.probability * (outcome.durationMs - meanMs) ** 2;
  }, 0) / weight;
  const times = outcomes.map((outcome) => outcome.durationMs);
  const minMs = Math.min(...times);
  const maxMs = Math.max(...times);
  return {
    type,
    input: handler.input,
    minMs,
    maxMs,
    meanMs,
    varianceMs2,
    ...handler.state === void 0 ? {} : { state: handler.state },
    ...handler.requestClass === void 0 ? {} : { requestClass: handler.requestClass },
    rangeMs: maxMs - minMs,
    jitterMs: Math.sqrt(varianceMs2)
  };
}
function analyzeExact(model) {
  return {
    handlers: model.types.flatMap((type) => type.handlers.map((handler) => handlerStatistics(type.id, handler))),
    hosts: model.hosts.map(({ id: id2, mttfMs, mttrMs }) => ({
      id: id2,
      mttfMs,
      mttrMs,
      availability: mttfMs === null ? 1 : mttfMs / (mttfMs + mttrMs),
      survival: mttfMs === null ? 1 : Math.exp(-model.experiment.horizonMs / mttfMs)
    }))
  };
}

// js/architecture-studio/connector-buffer.ts
var ConnectorBuffer = class {
  constructor(settings, operations, polling) {
    this.settings = settings;
    this.operations = operations;
    this.polling = polling;
  }
  waiting = [];
  blocked = [];
  transferring;
  ready = false;
  wakeScheduled = false;
  offer(item) {
    if (!this.transferring) {
      this.begin(item);
      item.accepted();
    } else if (this.waiting.length < this.settings.capacity) {
      this.store(item);
    } else if (this.settings.overflow === "block") {
      this.blocked.push(item);
      this.operations.trace("Connector blocked", item.envelope, "Waiting for space in the connector");
    } else {
      this.operations.reject(item.envelope);
      item.accepted();
    }
  }
  /** A blocked pipe wakes on an actual change of receiver capacity. A message queue wakes only on its next poll. */
  receiverChanged() {
    if (this.polling || !this.ready || this.wakeScheduled || !this.operations.receiverReady()) return;
    this.wakeScheduled = true;
    this.operations.schedule(0, () => {
      this.wakeScheduled = false;
      if (this.ready) this.finishTransfer();
    });
  }
  store(item) {
    this.waiting.push(item);
    this.operations.trace("Connector buffered", item.envelope, "Admitted to the waiting queue");
    item.accepted();
  }
  begin(item) {
    this.transferring = item;
    this.operations.trace("Connector transfer", item.envelope, "The first offer occupies the transfer lane");
    this.operations.transfer(item.source, item.envelope, () => {
      this.ready = true;
      this.finishTransfer();
    });
  }
  waitingSender() {
    while (this.blocked.length) {
      const item = this.blocked.shift();
      if (item.stillWaiting()) return item;
    }
    return void 0;
  }
  finishTransfer() {
    const { receiverReady, schedule, deliver } = this.operations;
    if (!receiverReady()) {
      this.operations.trace("Connector waiting", this.transferring.envelope, "The receiver cannot admit the head offer");
      if (this.polling) schedule(this.settings.retryMs, () => this.finishTransfer());
      return;
    }
    const item = this.transferring;
    this.ready = false;
    deliver(item.envelope);
    this.transferring = void 0;
    const next = this.waiting.shift();
    if (next) this.begin(next);
    const sender = this.waitingSender();
    if (sender) this.offer(sender);
  }
};

// js/architecture-studio/connector-join.ts
var CorrelatedJoin = class {
  constructor(required) {
    this.required = required;
  }
  received = /* @__PURE__ */ new WeakMap();
  receive(key, epoch, branch, invocation2) {
    let record2 = this.received.get(key);
    if (!record2 || record2.epoch !== epoch) {
      record2 = { epoch, branches: /* @__PURE__ */ new Map() };
      this.received.set(key, record2);
    }
    if (record2.branches.has(branch)) return { kind: "duplicate" };
    record2.branches.set(branch, invocation2);
    if (record2.branches.size < this.required) return { kind: "waiting" };
    return { kind: "complete", witnesses: Array.from(record2.branches, ([port, id2]) => `${port} (${id2})`) };
  }
};

// js/architecture-studio/network.ts
var pairKey = (from, to) => `${from}>${to}`;
var defaultBytes = 1024;
var idPattern = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
var amount = (value, minimum, maximum) => typeof value === "number" && Number.isFinite(value) && value >= minimum && value <= maximum;
var duration = (bytes, bandwidthMbps) => bytes * 8 / (1e3 * bandwidthMbps);
function networkIssues({ hosts, networkLinks, eventSizes }) {
  const faults = [];
  const report = (path2, message) => faults.push({ path: path2, message });
  if (eventSizes !== void 0) {
    if (!eventSizes || typeof eventSizes !== "object" || Array.isArray(eventSizes)) {
      report("eventSizes", "Enter event names and their payload sizes in bytes.");
    } else {
      for (const [event, bytes] of Object.entries(eventSizes)) {
        if (!idPattern.test(event) || !Number.isInteger(bytes) || !amount(bytes, 0, 1e9)) {
          report(`eventSizes.${event}`, "Use an event type and a whole size from zero to one billion bytes.");
        }
      }
    }
  }
  if (networkLinks === void 0) return faults;
  if (!Array.isArray(networkLinks) || networkLinks.length > 192) {
    report("networkLinks", "Enter up to 192 physical links.");
    return faults;
  }
  const hostIds = new Set(hosts.map((host) => host.id));
  const ids = /* @__PURE__ */ new Set();
  const connected = /* @__PURE__ */ new Set();
  function addDirection(from, to, path2) {
    const key = pairKey(from, to);
    if (connected.has(key)) report(path2, `A link already supplies the direction ${from} to ${to}.`);
    connected.add(key);
  }
  for (const [index, link] of networkLinks.entries()) {
    const path2 = `networkLinks[${index}]`;
    if (!link || typeof link !== "object" || Array.isArray(link)) {
      report(path2, "Enter a physical link.");
      continue;
    }
    if (typeof link.id !== "string" || !idPattern.test(link.id) || ids.has(link.id)) {
      report(`${path2}.id`, "Enter a unique link identifier.");
    }
    ids.add(link.id);
    if (!amount(link.latencyMs, 0, 1e12)) report(`${path2}.latencyMs`, "Use a propagation delay from zero to one trillion milliseconds.");
    if (!amount(link.bandwidthMbps, 1e-3, 1e9)) report(`${path2}.bandwidthMbps`, "Use a bandwidth from 0.001 to one billion megabits per second.");
    if (link.bidirectional !== void 0 && typeof link.bidirectional !== "boolean") {
      report(`${path2}.bidirectional`, "Choose one-way or bidirectional delivery.");
    }
    if (!hostIds.has(link.from)) report(`${path2}.from`, "Choose a source device.");
    if (!hostIds.has(link.to) || link.to === link.from) report(`${path2}.to`, "Choose a different destination device.");
    if (hostIds.has(link.from) && hostIds.has(link.to) && link.from !== link.to) {
      addDirection(link.from, link.to, path2);
      if (link.bidirectional) addDirection(link.to, link.from, path2);
    }
  }
  return faults;
}
var PhysicalNetwork = class {
  constructor(links = [], sizes = {}) {
    this.sizes = sizes;
    this.directions = links.flatMap(({ bidirectional, ...link }) => bidirectional ? [link, { ...link, from: link.to, to: link.from }] : [link]);
    for (const direction2 of this.directions) {
      const edges = this.#outgoing.get(direction2.from) ?? [];
      edges.push(direction2);
      this.#outgoing.set(direction2.from, edges);
    }
    for (const edges of this.#outgoing.values()) edges.sort((a, b) => a.id < b.id ? -1 : Number(a.id > b.id));
  }
  directions;
  #outgoing = /* @__PURE__ */ new Map();
  #paths = /* @__PURE__ */ new Map();
  bytes(event) {
    if (event === null) return 0;
    return Object.hasOwn(this.sizes, event) ? this.sizes[event] : defaultBytes;
  }
  route(from, to, event) {
    if (from === to) return [];
    const bytes = this.bytes(event);
    const key = `${from}>${to}:${bytes}`;
    if (!this.#paths.has(key)) this.#paths.set(key, this.#shortest(from, to, bytes));
    return this.#paths.get(key);
  }
  #shortest(from, to, bytes) {
    const pending = /* @__PURE__ */ new Map([[from, 0]]);
    const settled = /* @__PURE__ */ new Set();
    const previous = /* @__PURE__ */ new Map();
    while (pending.size) {
      const [node, cost] = [...pending].reduce((best, next) => next[1] < best[1] ? next : best);
      if (node === to) {
        const path2 = [];
        for (let hop = previous.get(to); hop; hop = previous.get(hop.from)) path2.push(hop);
        return path2.reverse();
      }
      pending.delete(node);
      settled.add(node);
      for (const direction2 of this.#outgoing.get(node) ?? []) {
        if (settled.has(direction2.to)) continue;
        const next = cost + direction2.latencyMs + duration(bytes, direction2.bandwidthMbps);
        if (next >= (pending.get(direction2.to) ?? Infinity)) continue;
        pending.set(direction2.to, next);
        previous.set(direction2.to, direction2);
      }
    }
    return null;
  }
};
var NetworkTransport = class {
  constructor(network, window, schedule, isHostUp) {
    this.network = network;
    this.window = window;
    this.schedule = schedule;
    this.isHostUp = isHostUp;
    for (const direction2 of network.directions) {
      this.#lanes.set(direction2, {
        nextFree: 0,
        waiting: [],
        head: 0,
        wakeScheduled: false,
        sample: { deliveredFrames: 0, deliveredBytes: 0, totalLatencyMs: 0, busyMs: 0 }
      });
    }
  }
  #lanes = /* @__PURE__ */ new Map();
  /** Frames wait in the link FIFO while their sending device is down; an in-flight frame finishes its hop. */
  #startWaiting(direction2, now) {
    const lane = this.#lanes.get(direction2);
    if (lane.wakeScheduled || !this.isHostUp(direction2.from)) return;
    while (lane.head < lane.waiting.length) {
      if (lane.nextFree > now) {
        const freeAt = lane.nextFree;
        lane.wakeScheduled = true;
        this.schedule(freeAt, () => {
          lane.wakeScheduled = false;
          this.#startWaiting(direction2, freeAt);
        });
        return;
      }
      lane.nextFree = lane.waiting[lane.head++](now);
      if (lane.head >= 256 && lane.head * 2 >= lane.waiting.length) {
        lane.waiting = lane.waiting.slice(lane.head);
        lane.head = 0;
      }
    }
    lane.waiting.length = 0;
    lane.head = 0;
  }
  deviceRepaired(host, now) {
    for (const direction2 of this.network.directions) {
      if (direction2.from === host) this.#startWaiting(direction2, now);
    }
  }
  send({ fromHost, toHost, event, timeMs }, deliver, observe) {
    const path2 = this.network.route(fromHost, toHost, event);
    if (!path2) return false;
    const bytes = this.network.bytes(event);
    const { start: windowStart, end: windowEnd } = this.window;
    const advance = (index, arrival) => {
      const direction2 = path2[index];
      if (!direction2) return deliver();
      const lane = this.#lanes.get(direction2);
      lane.waiting.push((begins) => {
        const finishes = begins + duration(bytes, direction2.bandwidthMbps);
        const reaches = finishes + direction2.latencyMs;
        lane.sample.busyMs += Math.max(0, Math.min(finishes, windowEnd) - Math.max(begins, windowStart));
        const { id: id2, from, to } = direction2;
        observe?.({ id: id2, from, to, enqueuedMs: arrival, startsMs: begins, arrivesMs: reaches, bytes });
        this.schedule(reaches, () => {
          if (reaches >= windowStart && reaches < windowEnd) {
            lane.sample.deliveredFrames += 1;
            lane.sample.deliveredBytes += bytes;
            lane.sample.totalLatencyMs += reaches - arrival;
          }
          advance(index + 1, reaches);
        });
        return finishes;
      });
      this.#startWaiting(direction2, arrival);
    };
    advance(0, timeMs);
    return true;
  }
  samples() {
    return new Map([...this.#lanes].map(([direction2, lane]) => [direction2, lane.sample]));
  }
};
function summarizeNetwork(network, window, runs) {
  const width = window.end - window.start;
  return {
    observationStartMs: window.start,
    observationEndMs: window.end,
    links: network.directions.map((direction2) => {
      const rate = new Samples();
      const busy = new Samples();
      const latency = new ReplicationRatio();
      let deliveredFrames = 0;
      let deliveredBytes = 0;
      for (const run of runs) {
        const sample2 = run.get(direction2);
        rate.add(sample2.deliveredBytes * 8 / (width * 1e3));
        busy.add(sample2.busyMs / width);
        latency.add(sample2.totalLatencyMs, sample2.deliveredFrames);
        deliveredFrames += sample2.deliveredFrames;
        deliveredBytes += sample2.deliveredBytes;
      }
      const { id: id2, from, to, latencyMs, bandwidthMbps } = direction2;
      return {
        id: id2,
        from,
        to,
        propagationMs: latencyMs,
        bandwidthMbps,
        deliveredFrames,
        deliveredBytes,
        throughputMbps: rate.interval({ minimum: 0 }),
        utilization: busy.interval(probabilityBounds),
        latencyMs: latency.interval({ minimum: 0 })
      };
    })
  };
}

// js/architecture-studio/observation-measurements.ts
var histogramBins = 8;
var tally = () => ({ eligible: 0, onTime: 0, late: 0, duplicates: 0, earlyObservations: 0 });
var ObservationMeasurements = class {
  constructor(definition, workloadDeadline) {
    this.definition = definition;
    this.deadline = definition.deadlineMs ?? workloadDeadline;
  }
  deadline;
  latency = new Samples({ quantiles: true });
  proportion = new ReplicationRatio();
  count = tally();
  offered = 0;
  applicable = 0;
  addRun(offered, count) {
    this.offered += offered;
    if (!count) return;
    this.applicable += offered;
    for (const key of Object.keys(this.count)) this.count[key] += count[key];
    this.proportion.add(count.onTime, count.eligible);
  }
  summary() {
    const { id: id2, output, requestClasses } = this.definition;
    const { eligible, onTime, late, earlyObservations } = this.count;
    return {
      id: id2,
      output,
      deadlineMs: this.deadline,
      ...requestClasses !== void 0 && { requestClasses: [...requestClasses] },
      offered: this.offered,
      applicable: this.applicable,
      ...this.count,
      observed: onTime + late + earlyObservations,
      missing: eligible - onTime - late,
      censored: this.applicable - eligible - earlyObservations,
      deadlineProbability: this.proportion.interval(probabilityBounds),
      latency: this.latency.durations(),
      latencyDistribution: this.latency.histogram(histogramBins)
    };
  }
};
var ObservationRun = class {
  constructor(measures, requestClass, horizon) {
    this.measures = measures;
    this.horizon = horizon;
    for (const measure2 of measures) {
      const { requestClasses, output } = measure2.definition;
      if (requestClasses !== void 0 && (requestClass === void 0 || !requestClasses.includes(requestClass))) continue;
      const count = tally();
      this.active.set(measure2, count);
      const watched = this.outputs.get(output) ?? [];
      watched.push({ measure: measure2, count });
      this.outputs.set(output, watched);
    }
  }
  active = /* @__PURE__ */ new Map();
  outputs = /* @__PURE__ */ new Map();
  offered = 0;
  offer(time) {
    this.offered += 1;
    for (const [measure2, count] of this.active) {
      if (atOrBefore(time + measure2.deadline, this.horizon)) count.eligible += 1;
    }
  }
  observe(output, request, time) {
    const watched = this.outputs.get(output);
    if (!watched) return void 0;
    const seen = request.observedMilestones ??= /* @__PURE__ */ new Set();
    return watched.map(({ measure: measure2, count }) => {
      const { id: id2 } = measure2.definition;
      const duplicate = seen.has(id2);
      if (duplicate) count.duplicates += 1;
      else {
        seen.add(id2);
        const deadline = request.arrival + measure2.deadline;
        if (!atOrBefore(deadline, this.horizon)) count.earlyObservations += 1;
        else if (atOrBefore(time, deadline)) count.onTime += 1;
        else count.late += 1;
        measure2.latency.add(time - request.arrival);
      }
      return { id: id2, duplicate };
    });
  }
  finish() {
    for (const measure2 of this.measures) measure2.addRun(this.offered, this.active.get(measure2));
  }
};

// js/architecture-studio/execution-sequences.ts
var maxReplications = 8;
var maxSamples = 128;
var maxMessages = 64;
var ExecutionRecorder = class {
  sequences;
  arrivalsPerWorkload;
  constructor(model, origins) {
    this.arrivalsPerWorkload = Math.min(8, Math.max(
      1,
      Math.floor(maxSamples / (model.workloads.length * Math.min(model.experiment.replications, maxReplications)))
    ));
    this.sequences = {
      samples: [],
      truncated: false,
      participants: Object.fromEntries(model.instances.map(({ id: id2, type, host }) => [id2, { type, host, reference: origins?.[id2]?.reference ?? id2 }]))
    };
  }
  start(workloadId, request, replication, ordinal, startedAtMs) {
    if (replication > maxReplications || ordinal > this.arrivalsPerWorkload || this.sequences.samples.length >= maxSamples) {
      this.sequences.truncated = true;
      return;
    }
    const sample2 = { workloadId, request, replication, startedAtMs, messages: [], truncated: false };
    this.sequences.samples.push(sample2);
    return sample2;
  }
  result() {
    return this.sequences;
  }
};
function appendExecutionMessage(sample2, message) {
  if (sample2.messages.length < maxMessages) sample2.messages.push(message);
  else sample2.truncated = true;
}

// js/architecture-studio/simulator.ts
var MAX_EVENTS = 5e5;
var MAX_TRACE_ENTRIES = 300;
function subscriptionSelection(topic, matches2, receivers) {
  const label = topic === void 0 ? "Unclassified request" : `Request class ${topic}`;
  const summary = `${label} matched ${matches2} of ${receivers.length} subscriber attachments.`;
  if (matches2 === receivers.length) return summary;
  const skipped = receivers.filter((receiver2) => receiver2.match !== void 0 && receiver2.match !== topic);
  const sample2 = skipped.slice(0, 3).map((receiver2) => `${receiver2.authoredEndpoint} (matches ${receiver2.match})`);
  const additional = skipped.length - sample2.length;
  return `${summary} Filtered ${sample2.join(", ")}${additional ? ` and ${additional} more` : ""}.`;
}
function randomOrigin(instance) {
  return instance.streamId ?? instance.id;
}
var connectorProtocols = Object.freeze({
  queue: Object.freeze({ recipients: "all", release: "admission" }),
  call: Object.freeze({ recipients: "one", release: "terminal" }),
  dispatch: Object.freeze({ recipients: "policy", release: "admission" })
});
function randomStream(seed, replication, identity) {
  let state = seed ^ Math.imul(replication + 1, 2654435769);
  for (const character of identity) {
    state = Math.imul(state ^ character.charCodeAt(0), 16777619);
  }
  return () => {
    state = state + 1831565813 | 0;
    let word = Math.imul(state ^ state >>> 15, state | 1);
    word ^= word + Math.imul(word ^ word >>> 7, word | 61);
    return (((word ^ word >>> 14) >>> 0) + 0.5) / 4294967296;
  };
}
function exponential(meanMs, random) {
  return -Math.log1p(-random()) * meanMs;
}
function compileGuard(handler) {
  const alternatives = handler.outcomes.filter((outcome) => outcome.probability > 0);
  return {
    state: handler.state,
    requestClass: handler.requestClass,
    alternatives,
    totalWeight: alternatives.reduce((sum, outcome) => sum + outcome.probability, 0)
  };
}
function specificity(guard) {
  return 2 * Number(guard.state !== void 0) + Number(guard.requestClass !== void 0);
}
function compile(model) {
  const types = new Map(model.types.map((type) => [type.id, type]));
  const inputs = /* @__PURE__ */ new Map();
  const connections = /* @__PURE__ */ new Map();
  for (const instance of model.instances) {
    for (const handler of types.get(instance.type).handlers) {
      const address = `${instance.id}.${handler.input}`;
      const input = inputs.get(address) ?? { instanceId: instance.id, guards: [] };
      input.guards.push(compileGuard(handler));
      inputs.set(address, input);
    }
  }
  for (const input of inputs.values()) {
    input.guards.sort((first, second) => specificity(second) - specificity(first));
  }
  for (const connection of model.connections) {
    const outgoing = connections.get(connection.from) ?? [];
    outgoing.push(connection);
    connections.set(connection.from, outgoing);
  }
  return { types, inputs, connections };
}
var ObservationWindow = class {
  constructor(start, end) {
    this.start = start;
    this.end = end;
  }
  contains(time) {
    return this.start <= time && time < this.end;
  }
  overlap(from, to) {
    return Math.max(0, Math.min(this.end, to) - Math.max(this.start, from));
  }
  rate(events) {
    return events * 1e3 / (this.end - this.start);
  }
};
var HostRuntime = class {
  constructor(definition, random, window) {
    this.definition = definition;
    this.random = random;
    this.window = window;
  }
  up = true;
  epoch = 0;
  busy = 0;
  energyJ = 0;
  observedWindowEnergyJ = 0;
  upTime = 0;
  availableLaneTime = 0;
  busyLaneTime = 0;
  lastTime = 0;
  instances = [];
  advanceTo(time) {
    const interval = time - this.lastTime;
    const { idleW, activeW, downW } = this.definition;
    const watts = this.up ? idleW + activeW * this.busy : downW;
    const observedTime = this.window.overlap(this.lastTime, time);
    this.energyJ += watts * (interval / 1e3);
    this.observedWindowEnergyJ += watts * (observedTime / 1e3);
    if (this.up) {
      this.upTime += interval;
      this.availableLaneTime += this.definition.slots * observedTime;
      this.busyLaneTime += this.busy * observedTime;
    }
    this.lastTime = time;
  }
};
var InstanceRuntime = class {
  constructor(definition, component, host, random) {
    this.definition = definition;
    this.component = component;
    this.host = host;
    this.random = random;
    this.state = component.initialState;
    host.instances.push(this);
  }
  active = null;
  queue = [];
  state;
  canAccept() {
    if (!this.host.up) return false;
    const canStart = !this.active && this.host.busy < this.host.definition.slots;
    return canStart || this.queue.length < this.definition.queue;
  }
};
function observeTarget(binding, time) {
  const { target } = binding;
  return {
    measuredAt: time,
    eligible: target.host.up,
    queueLength: target.queue.length,
    admissible: target.canAccept(),
    load: target.queue.length + Number(target.active !== null)
  };
}
var ControllerRuntime = class {
  constructor(definition, owner2, bindings, random) {
    this.definition = definition;
    this.owner = owner2;
    this.bindings = bindings;
    this.random = random;
    this.policy = createRoutingRuntime(definition.definition);
  }
  policy;
  reports = /* @__PURE__ */ new Map();
  reset() {
    this.policy.reset();
    this.reports.clear();
  }
  sample(time) {
    return new Map(this.bindings.map((binding) => [binding.link.to, observeTarget(binding, time)]));
  }
  applyReport(endpoint, report) {
    if ((this.reports.get(endpoint)?.measuredAt ?? -Infinity) <= report.measuredAt) this.reports.set(endpoint, report);
  }
  targets(time, explain) {
    const { telemetry, weights } = this.definition;
    return this.bindings.map((binding) => {
      const id2 = binding.link.to;
      const weight = weights[id2] ?? 1;
      if (telemetry.kind === "blind") {
        return { id: id2, eligible: true, queueLength: null, weight, ...explain && { observation: { kind: "blind" } } };
      }
      const report = telemetry.kind === "live" ? observeTarget(binding, time) : this.reports.get(id2);
      const expired = report && telemetry.maxAgeMs !== void 0 && !atOrBefore(time, report.measuredAt + telemetry.maxAgeMs);
      const observation = (() => {
        if (!explain) return void 0;
        if (!report) return { kind: "unavailable" };
        return { kind: expired ? "expired" : telemetry.kind, measuredAtMs: report.measuredAt, ageMs: time - report.measuredAt };
      })();
      const known = !expired && report;
      const target = { id: id2, eligible: Boolean(known && known.eligible), queueLength: known ? known.queueLength : null, weight };
      return { ...target, ...known && { admissible: known.admissible, load: known.load }, ...observation && { observation } };
    });
  }
};
function emptyCounts() {
  return {
    arrivals: 0,
    observed: 0,
    eligible: 0,
    onTime: 0,
    duplicates: 0,
    rejected: 0,
    successful: 0,
    successfulEligible: 0,
    successfulOnTime: 0
  };
}
var Readiness = class {
  constructor(initiallyReady) {
    this.initiallyReady = initiallyReady;
    this.ready = initiallyReady;
  }
  ready;
  upTime = 0;
  firstLoss = null;
  outageStart = null;
  lastTime = 0;
  change(ready, time, repairs) {
    if (ready === this.ready) return;
    if (this.ready) {
      this.upTime += time - this.lastTime;
      this.firstLoss ??= time;
      this.outageStart = time;
    } else if (this.outageStart !== null) {
      repairs.add(time - this.outageStart);
      this.outageStart = null;
    }
    this.ready = ready;
    this.lastTime = time;
  }
  availableFraction(horizon) {
    const upTime = this.upTime + (this.ready ? horizon - this.lastTime : 0);
    return upTime / horizon;
  }
};
var AssertionMeasurements = class {
  constructor(definition) {
    this.definition = definition;
  }
  observed = 0;
  passed = 0;
  failed = 0;
  censored = 0;
  evaluate(packet, count, horizon) {
    const { withinMs } = this.definition;
    const supported = withinMs === void 0 || atOrBefore(packet.arrival + withinMs, horizon);
    const passes = supported ? count === this.definition.count : null;
    if (packet.cohort) {
      this.observed += count;
      if (!supported) this.censored += 1;
      else if (passes) this.passed += 1;
      else this.failed += 1;
    }
    return passes;
  }
  summary() {
    return {
      output: this.definition.output,
      count: this.definition.count,
      withinMs: this.definition.withinMs ?? null,
      observed: this.observed,
      evaluated: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      censored: this.censored
    };
  }
};
function markSuccessful(packet, window) {
  if (packet.matchedAt === null) return;
  if (window.contains(packet.matchedAt)) packet.workload.completionsInWindow += 1;
  if (!packet.cohort) return;
  packet.workload.counts.successful += 1;
  if (packet.eligible && atOrBefore(packet.matchedAt, packet.deadline)) packet.workload.counts.successfulOnTime += 1;
}
var WorkloadMeasurements = class {
  counts = emptyCounts();
  latency = new Samples({ quantiles: true });
  deadlineProbability = new ReplicationRatio();
  successfulDeadlineProbability = new ReplicationRatio();
  completionRateFraction = new ReplicationRatio();
  throughput = new Samples();
  offered = new Samples();
  availability = new Samples();
  missionReliability = new Samples();
  firstFailure = new Samples();
  repair = new Samples();
  firstFailures = 0;
  censoredFirstFailures = 0;
  censoredRepairs = 0;
  assertions;
  observations;
  constructor(workload) {
    this.assertions = (workload.assertions ?? []).map((assertion) => new AssertionMeasurements(assertion));
    this.observations = (workload.observations ?? []).map((observation) => new ObservationMeasurements(observation, workload.deadlineMs));
  }
  addRun(workload, horizon, window) {
    const { counts, readiness } = workload;
    workload.observations?.finish();
    for (const packet of workload.pendingAssertions) {
      const outcomes = this.assertions.map((metric, index) => metric.evaluate(packet, packet.assertionMatches[index], horizon));
      if (packet.cohort && packet.sequence) {
        const failures = outcomes.flatMap((outcome, index) => outcome === false ? [{ index, observed: packet.assertionMatches[index] }] : []);
        if (failures.length) packet.sequence.failedAssertions = failures;
      }
      if (packet.eligible && outcomes.every((outcome) => outcome !== null)) counts.successfulEligible += 1;
      if (outcomes.every((outcome) => outcome === true)) markSuccessful(packet, window);
    }
    for (const key of Object.keys(this.counts)) {
      this.counts[key] += counts[key];
    }
    this.deadlineProbability.add(counts.onTime, counts.eligible);
    this.successfulDeadlineProbability.add(counts.successfulOnTime, counts.successfulEligible);
    this.completionRateFraction.add(workload.completionsInWindow, counts.arrivals);
    this.offered.add(window.rate(counts.arrivals));
    this.throughput.add(window.rate(workload.completionsInWindow));
    this.availability.add(readiness.availableFraction(horizon));
    if (readiness.outageStart !== null) this.censoredRepairs += 1;
    if (!readiness.initiallyReady) return;
    this.firstFailure.add(readiness.firstLoss ?? horizon);
    this.missionReliability.add(Number(readiness.firstLoss === null));
    if (readiness.firstLoss === null) this.censoredFirstFailures += 1;
    else this.firstFailures += 1;
  }
  summary(id2) {
    const { arrivals, observed, eligible } = this.counts;
    const { n: repairs, mean: mttrMs } = this.repair.interval();
    return {
      id: id2,
      ...this.counts,
      unobserved: arrivals - observed,
      rightCensored: arrivals - eligible,
      latency: this.latency.durations(),
      deadlineProbability: this.deadlineProbability.interval(probabilityBounds),
      successfulDeadlineProbability: this.successfulDeadlineProbability.interval(probabilityBounds),
      completionRateFraction: this.completionRateFraction.interval({ minimum: 0 }),
      offeredPerSecond: this.offered.interval(),
      throughputPerSecond: this.throughput.interval(),
      availability: this.availability.interval(probabilityBounds),
      mttfMs: this.firstFailure.interval(),
      missionReliability: this.missionReliability.interval(probabilityBounds),
      firstFailures: this.firstFailures,
      censoredFirstFailures: this.censoredFirstFailures,
      mttrMs,
      repairs,
      censoredRepairs: this.censoredRepairs,
      assertions: this.assertions.map((assertion) => assertion.summary()),
      ...this.observations.length > 0 && { observations: this.observations.map((observation) => observation.summary()) }
    };
  }
};
var Measurements = class {
  energy = new Samples();
  observedWindowEnergy = new Samples();
  hosts;
  instances;
  workloads;
  rejectedDispatches = 0;
  stochastic = false;
  constructor(model) {
    this.hosts = new Map(model.hosts.map((host) => [host.id, {
      energy: new Samples(),
      windowEnergy: new Samples(),
      availability: new Samples(),
      utilization: new Samples()
    }]));
    this.instances = new Map(model.instances.map((instance) => [instance.id, { execution: new Samples({ quantiles: true }), rejected: 0, aborted: 0 }]));
    this.workloads = new Map(model.workloads.map((workload) => [workload.id, new WorkloadMeasurements(workload)]));
  }
  addRun(hosts, workloads, horizon, window) {
    let energy = 0;
    let windowEnergy = 0;
    for (const host of hosts) {
      host.advanceTo(horizon);
      const counters = this.hosts.get(host.definition.id);
      counters.energy.add(host.energyJ);
      counters.windowEnergy.add(host.observedWindowEnergyJ);
      counters.availability.add(host.upTime / horizon);
      if (host.availableLaneTime > 0) counters.utilization.add(host.busyLaneTime / host.availableLaneTime);
      energy += host.energyJ;
      windowEnergy += host.observedWindowEnergyJ;
    }
    this.energy.add(energy);
    this.observedWindowEnergy.add(windowEnergy);
    for (const workload of workloads) this.workloads.get(workload.definition.id).addRun(workload, horizon, window);
  }
  summary() {
    return {
      sampling: this.stochastic ? "stochastic" : "deterministic",
      energyJ: this.energy.interval(),
      observedWindowEnergyJ: this.observedWindowEnergy.interval(),
      rejectedDispatches: this.rejectedDispatches,
      hosts: Array.from(this.hosts, ([id2, metrics]) => ({
        id: id2,
        energyJ: metrics.energy.interval(),
        observedWindowEnergyJ: metrics.windowEnergy.interval(),
        availability: metrics.availability.interval(probabilityBounds),
        utilization: metrics.utilization.interval(probabilityBounds)
      })),
      instances: Array.from(this.instances, ([id2, { execution, rejected, aborted }]) => ({ id: id2, execution: execution.durations(), rejected, aborted })),
      workloads: Array.from(this.workloads, ([id2, metrics]) => metrics.summary(id2))
    };
  }
};
var SimulationRun = class {
  constructor(model, topology, options) {
    this.topology = topology;
    this.options = options;
    const { seed, horizonMs, observationStartMs, observationEndMs } = model.experiment;
    const randomFor = (identity) => {
      const draw2 = randomStream(seed, options.replication, identity);
      return () => {
        options.measurements.stochastic = true;
        return draw2();
      };
    };
    this.horizon = horizonMs;
    this.window = new ObservationWindow(observationStartMs ?? 0, observationEndMs ?? horizonMs);
    this.transport = new NetworkTransport(
      options.network.specification,
      this.window,
      (time, callback) => this.schedule(time, 3 /* Delivery */, callback),
      (host) => this.hosts.get(host).up
    );
    for (const host of model.hosts) this.hosts.set(host.id, new HostRuntime(host, randomFor(`host:${host.id}`), this.window));
    for (const instance of model.instances) {
      const component = this.topology.types.get(instance.type);
      const origin = randomOrigin(instance);
      this.instances.set(instance.id, new InstanceRuntime(instance, component, this.hosts.get(instance.host), randomFor(`instance:${origin}`)));
    }
    for (const controller of options.controllers) {
      const links = this.topology.connections.get(controller.output);
      const bindings = links.map((link) => ({ link, target: this.targetInstance(link.to) }));
      const owner2 = this.instances.get(controller.instance);
      const localPort = controller.output.slice(controller.instance.length + 1);
      const origin = randomOrigin(owner2.definition);
      this.controllers.set(controller.output, new ControllerRuntime(controller, owner2, bindings, randomFor(`route:${origin}.${localPort}`)));
    }
    for (const connector of options.namedConnectors) this.mountConnector(connector);
    this.workloads = model.workloads.map((definition) => {
      const { observations } = options.measurements.workloads.get(definition.id);
      return {
        definition,
        random: randomFor(`workload:${definition.id}`),
        counts: emptyCounts(),
        readiness: new Readiness(this.isReachable(definition)),
        injections: 0,
        completionsInWindow: 0,
        pendingAssertions: [],
        ...observations.length > 0 && { observations: new ObservationRun(observations, definition.requestClass, this.horizon) }
      };
    });
  }
  calendar = new EventQueue();
  hosts = /* @__PURE__ */ new Map();
  instances = /* @__PURE__ */ new Map();
  controllers = /* @__PURE__ */ new Map();
  departures = /* @__PURE__ */ new Map();
  buffersByHost = /* @__PURE__ */ new Map();
  workloads;
  horizon;
  window;
  transport;
  now = 0;
  admitted = 0;
  invocationSequence = 0;
  scheduledEvents = 0;
  trace = [];
  traceTruncated = false;
  run() {
    for (const host of this.hosts.values()) this.scheduleHostTransition(host);
    for (const controller of this.controllers.values()) {
      if (controller.definition.telemetry.kind === "sampled") this.scheduleTelemetry(controller, 0);
    }
    for (const workload of this.workloads) this.scheduleArrival(workload);
    for (let event = this.calendar.next(); event; event = this.calendar.next()) {
      this.now = event.timeMs;
      event.run();
    }
    this.options.measurements.addRun(this.hosts.values(), this.workloads, this.horizon, this.window);
  }
  networkSamples() {
    return this.transport.samples();
  }
  schedule(time, priority, callback) {
    if (!atOrBefore(time, this.horizon)) return;
    if (this.scheduledEvents >= this.options.eventLimit) {
      throw new Error("The simulation exceeded its event budget. Shorten the horizon, reduce the replications or input rate, or add a delay to feedback.");
    }
    this.scheduledEvents += 1;
    this.calendar.add(Math.min(time, this.horizon), priority, callback);
  }
  record(event, subject, detail, invocation2, status, routing) {
    if (this.options.replication > 0) return;
    if (this.trace.length >= MAX_TRACE_ENTRIES) {
      this.traceTruncated = true;
      return;
    }
    const entry = {
      timeMs: this.now,
      event,
      subject,
      detail,
      request: invocation2?.packet.request ?? null,
      invocation: invocation2?.id ?? null,
      parentInvocation: invocation2?.parent ?? null,
      ...invocation2?.definition === void 0 ? {} : { definition: invocation2.definition },
      ...status === void 0 ? {} : { status },
      ...routing === void 0 ? {} : { routing }
    };
    this.trace.push(entry);
    return entry;
  }
  isReachable({ target, completion, requestClass }) {
    return this.options.reachable(target, completion, (host) => this.hosts.get(host).up, requestClass);
  }
  createInvocation(packet, parent, definition) {
    return { id: `invocation-${++this.invocationSequence}`, parent: parent?.id ?? null, createdAtMs: this.now, definition, packet, call: parent?.call };
  }
  recordMessage(invocation2, message) {
    const { sequence } = invocation2.packet;
    if (!sequence) return;
    appendExecutionMessage(sequence, {
      ...message,
      timeMs: this.now,
      invocation: invocation2.id,
      parentInvocation: invocation2.parent
    });
  }
  scheduleHostTransition(host) {
    const delay = host.up ? host.definition.mttfMs : host.definition.mttrMs;
    if (delay === null) return;
    this.schedule(this.now + exponential(delay, host.random), 0 /* HostState */, () => this.changeHostState(host));
  }
  scheduleTelemetry(controller, time) {
    const { telemetry } = controller.definition;
    this.schedule(time, 2 /* Terminal */, () => {
      const { host } = controller.owner;
      if (host.up) {
        const epoch = host.epoch;
        const reports = controller.sample(this.now);
        this.schedule(this.now + (telemetry.delayMs ?? 0), 2 /* Terminal */, () => {
          for (const [endpoint, report] of reports) {
            this.transmit(endpoint, controller.definition.output, null, () => {
              if (host.up && host.epoch === epoch) controller.applyReport(endpoint, report);
            });
          }
        });
      }
      this.scheduleTelemetry(controller, time + telemetry.periodMs);
    });
  }
  changeHostState(host) {
    host.advanceTo(this.now);
    host.up = !host.up;
    this.record(host.up ? "Host repaired" : "Host failed", host.definition.id, host.up ? "Host is available" : "Host is unavailable");
    if (!host.up) {
      host.epoch += 1;
      this.abortHostJobs(host);
      for (const controller of this.controllers.values()) {
        if (controller.owner.host === host) controller.reset();
      }
    } else {
      this.transport.deviceRepaired(host.definition.id, this.now);
      this.notifyConnectorBuffers(host);
    }
    for (const workload of this.workloads) {
      const { repair } = this.options.measurements.workloads.get(workload.definition.id);
      workload.readiness.change(this.isReachable(workload.definition), this.now, repair);
    }
    this.scheduleHostTransition(host);
  }
  abortHostJobs(host) {
    host.busy = 0;
    for (const instance of host.instances) {
      const jobs = instance.active ? [instance.active, ...instance.queue] : instance.queue;
      instance.active = null;
      instance.queue = [];
      instance.state = instance.component.initialState;
      this.options.measurements.instances.get(instance.definition.id).aborted += jobs.length;
      for (const job of jobs) {
        job.phase = "finished";
        this.record("Aborted", job.address, "The host failed before the job settled", job.invocation, "aborted");
        this.settleJob(job, "aborted");
      }
    }
  }
  scheduleArrival(source) {
    const { schedule, startMs, intervalMs, untilMs } = source.definition;
    const count = source.injections;
    if (schedule === "once" && count > 0) return;
    let time = startMs;
    if (schedule === "periodic") time += count * intervalMs;
    if (schedule === "poisson") time = (count ? this.now : startMs) + exponential(intervalMs, source.random);
    if (untilMs !== null && atOrBefore(untilMs, time)) return;
    this.schedule(time, 3 /* Delivery */, () => this.arrive(source));
  }
  arrive(source) {
    const deadline = this.now + source.definition.deadlineMs;
    source.injections += 1;
    const cohort = this.window.contains(this.now);
    const packet = {
      request: `${source.definition.id}:${source.injections}`,
      workload: source,
      arrival: this.now,
      deadline,
      eligible: cohort && atOrBefore(deadline, this.horizon),
      cohort,
      matchedAt: null
    };
    if (source.definition.assertions?.length) {
      packet.assertionMatches = source.definition.assertions.map(() => 0);
      source.pendingAssertions.push(packet);
    }
    if (cohort) {
      source.counts.arrivals += 1;
      source.observations?.offer(this.now);
    }
    if (packet.eligible) {
      source.counts.eligible += 1;
      if (!packet.assertionMatches) source.counts.successfulEligible += 1;
    }
    packet.sequence = this.options.executions.start(
      source.definition.id,
      packet.request,
      this.options.replication + 1,
      source.injections,
      this.now
    );
    const invocation2 = this.createInvocation(packet, void 0, source.definition.id);
    this.record("Arrival", source.definition.target, `Workload ${source.definition.id}`, invocation2);
    if (packet.sequence) this.recordMessage(invocation2, {
      kind: "arrival",
      from: null,
      to: source.definition.target,
      event: this.options.network.ports.get(source.definition.target).event
    });
    this.admit(source.definition.target, invocation2);
    this.scheduleArrival(source);
  }
  targetInstance(address) {
    return this.instances.get(this.topology.inputs.get(address).instanceId);
  }
  admit(address, invocation2, settle) {
    const input = this.topology.inputs.get(address);
    const instance = this.instances.get(input.instanceId);
    if (!instance.canAccept()) {
      this.reject(address, invocation2, instance.host.up ? "The waiting queue is full" : "The host is unavailable", instance);
      settle?.("rejected");
      return;
    }
    const job = { input, instance, invocation: invocation2, address, settle, order: this.admitted++, phase: "waiting" };
    instance.queue.push(job);
    this.record("Admitted", address, "Input accepted", invocation2);
    this.startAvailable(instance.host);
  }
  reject(address, invocation2, reason, instance) {
    if (instance) this.options.measurements.instances.get(instance.definition.id).rejected += 1;
    else this.options.measurements.rejectedDispatches += 1;
    if (invocation2.packet.cohort) invocation2.packet.workload.counts.rejected += 1;
    this.record("Rejected", address, reason, invocation2, "rejected");
  }
  startAvailable(host) {
    while (host.up && host.busy < host.definition.slots) {
      let oldest;
      for (const instance of host.instances) {
        const next = instance.queue[0];
        if (!instance.active && next && (!oldest || next.order < oldest.order)) oldest = next;
      }
      if (!oldest) break;
      this.startService(oldest);
    }
    this.notifyConnectorBuffers(host);
  }
  startService(job) {
    const { instance, input, invocation: invocation2 } = job;
    instance.queue.shift();
    const requestClass = invocation2.packet.workload.definition.requestClass;
    const guard = input.guards.find((candidate) => (candidate.state === void 0 || candidate.state === instance.state) && (candidate.requestClass === void 0 || candidate.requestClass === requestClass));
    if (!guard) {
      job.phase = "finished";
      this.reject(job.address, invocation2, "No handler guard matches the current state and request class", instance);
      this.settleJob(job, "rejected");
      return;
    }
    instance.active = job;
    job.phase = "processing";
    instance.host.advanceTo(this.now);
    instance.host.busy += 1;
    const selected = this.chooseOutcome(guard, instance.random);
    this.record("Service starts", job.address, `Duration ${selected.durationMs} ms`, invocation2);
    this.schedule(this.now + selected.durationMs, 1 /* ServiceFinish */, () => this.finishService(job, selected));
  }
  chooseOutcome(guard, random) {
    if (guard.alternatives.length === 1) return guard.alternatives[0];
    let threshold = random() * guard.totalWeight;
    for (const outcome of guard.alternatives) {
      threshold -= outcome.probability;
      if (threshold < 0) return outcome;
    }
    return guard.alternatives[guard.alternatives.length - 1];
  }
  finishService(job, outcome) {
    if (job.phase !== "processing") return;
    const { instance, invocation: invocation2 } = job;
    instance.host.advanceTo(this.now);
    instance.host.busy -= 1;
    job.phase = "emitting";
    this.options.measurements.instances.get(instance.definition.id).execution.add(outcome.durationMs);
    this.record("Service finishes", job.address, "Processor lane released", invocation2);
    if (outcome.nextState !== void 0) {
      instance.state = outcome.nextState;
      this.record("State changes", instance.definition.id, `Entered state ${outcome.nextState}`, invocation2);
    }
    this.scheduleTimers(job, outcome.timers ?? []);
    this.emitFrom(job, outcome, 0);
    this.startAvailable(instance.host);
  }
  scheduleTimers(job, timers) {
    const { instance, invocation: invocation2 } = job;
    const epoch = instance.host.epoch;
    for (const timer of timers) {
      const address = `${instance.definition.id}.${timer.input}`;
      const timed = this.createInvocation(invocation2.packet, invocation2, address);
      this.record("Timer scheduled", address, `Delay ${timer.delayMs} ms`, timed);
      this.schedule(this.now + timer.delayMs, 3 /* Delivery */, () => {
        if (instance.host.epoch !== epoch) {
          this.record("Aborted", address, "Timer belonged to an earlier host execution", timed, "aborted");
          return;
        }
        this.admit(address, timed);
      });
    }
  }
  emitFrom(job, outcome, next) {
    if (job.phase !== "emitting") return;
    const { invocation: invocation2 } = job;
    for (let position = next; position < outcome.emit.length; position += 1) {
      const address = `${job.instance.definition.id}.${outcome.emit[position]}`;
      const output = this.record("Output", address, "Event emitted", invocation2);
      this.observe(address, invocation2.packet, output);
      const departure = this.departures.get(address);
      if (departure) {
        departure(job, () => this.emitFrom(job, outcome, position + 1));
        return;
      }
      const links = this.topology.connections.get(address);
      if (!links) {
        if (invocation2.packet.sequence) this.recordMessage(invocation2, {
          kind: "output",
          from: address,
          to: null,
          event: this.options.network.ports.get(address).event
        });
        continue;
      }
      this.send(links, invocation2, () => this.emitFrom(job, outcome, position + 1));
      return;
    }
    job.phase = "finished";
    job.instance.active = null;
    this.record("Completed", job.address, "Invocation completed", invocation2, "completed");
    this.settleJob(job, "completed");
    for (const { address, invocation: reply } of job.returns ?? []) this.admit(address, reply);
    this.startAvailable(job.instance.host);
  }
  observe(address, packet, output) {
    const { definition, counts, observations } = packet.workload;
    if (packet.cohort && observations) {
      const observed = observations.observe(address, packet, this.now);
      if (output && observed) output.observations = observed;
    }
    if (packet.assertionMatches) {
      for (const [index, assertion] of definition.assertions.entries()) {
        if (assertion.output === address && (assertion.withinMs === void 0 || atOrBefore(this.now, packet.arrival + assertion.withinMs))) {
          packet.assertionMatches[index] += 1;
        }
      }
    }
    if (address !== definition.completion) return;
    if (packet.matchedAt !== null) {
      if (packet.cohort) counts.duplicates += 1;
      return;
    }
    packet.matchedAt = this.now;
    if (!packet.assertionMatches) markSuccessful(packet, this.window);
    if (!packet.cohort) return;
    counts.observed += 1;
    if (packet.eligible && atOrBefore(this.now, packet.deadline)) counts.onTime += 1;
    this.options.measurements.workloads.get(definition.id).latency.add(this.now - packet.arrival);
  }
  settleJob(job, status) {
    const { settle } = job;
    if (settle) this.schedule(this.now, 2 /* Terminal */, () => settle(status));
  }
  transfer(source, target, invocation2, delayMs, arrive, { immediate = false, onHandoff, messageKind = "async", blocking, sentAtMs = invocation2.createdAtMs } = {}) {
    const event = this.options.network.ports.get(source).event;
    const receive = messageKind && invocation2.packet.sequence ? () => {
      this.recordMessage(invocation2, {
        kind: messageKind,
        from: source,
        to: target,
        event,
        sentAtMs,
        connection: invocation2.definition,
        ...blocking !== void 0 && { blocking }
      });
      arrive();
    } : arrive;
    const transmit = () => {
      this.transmit(source, target, event, receive, invocation2);
      onHandoff?.();
    };
    if (immediate) transmit();
    else this.schedule(this.now + delayMs, 3 /* Delivery */, transmit);
  }
  transmit(source, target, event, arrive, invocation2) {
    const { ports } = this.options.network;
    const fromHost = ports.get(source).host;
    const toHost = ports.get(target).host;
    if (fromHost === toHost) return arrive();
    const sent = this.transport.send({ fromHost, toHost, event, timeMs: this.now }, arrive, (hop) => {
      const entry = this.record(
        "Network hop",
        hop.id,
        `${event ?? "Control frame"}, ${hop.bytes} bytes from ${hop.from} to ${hop.to}. Serializes at ${hop.startsMs} ms and arrives at ${hop.arrivesMs} ms.`,
        invocation2
      );
      if (entry) entry.definition = `network-link:${hop.id}`;
    });
    if (!sent) throw new Error(`No physical network path carries ${event ?? "the control frame"} from ${fromHost} to ${toHost}.`);
  }
  mountConnector(connector) {
    const { attachments, operations, settings } = connector;
    if (operations.includes("open-call")) {
      const call2 = connectorCall(connector);
      for (const { request, returning } of call2.callers) this.departures.set(
        request.endpoint,
        (job, resume) => this.sendCall(connector, call2.callee, call2.response, request.endpoint, returning, job, resume)
      );
      this.departures.set(call2.response.endpoint, (job, resume) => {
        this.matchCallReply(connector, call2.response.endpoint, job.invocation);
        resume();
      });
      return;
    }
    const receivers = attachments.filter((binding) => binding.direction === "output");
    const senders = attachments.filter((binding) => binding.direction === "input");
    if (operations.includes("collect-branch")) {
      const receiver2 = receivers[0].endpoint;
      const host = this.targetInstance(receiver2).host;
      const gate = new CorrelatedJoin(senders.length);
      for (const sender of senders) this.departures.set(sender.endpoint, (job, resume) => {
        const branch = this.connectorInvocation(connector, job.invocation);
        this.transfer(sender.endpoint, receiver2, branch, settings.delayMs, () => {
          if (!host.up) return this.rejectConnector("Join unavailable", connector, "The join receiver is down", branch);
          const result = gate.receive(branch.packet, host.epoch, sender.endpoint, branch.id);
          if (result.kind === "complete") {
            this.record("Join released", connector.reference, `Received all branches: ${result.witnesses.join(", ")}`, branch);
            this.deliverConnector(receiver2, branch);
          } else {
            this.record(result.kind === "duplicate" ? "Duplicate branch" : "Join waiting", connector.reference, sender.endpoint, branch);
          }
        });
        resume();
      });
    } else if (operations.includes("enqueue-fifo")) {
      const buffer = this.mountConnectorBuffer(connector, receivers);
      for (const sender of senders) this.departures.set(sender.endpoint, (job, accepted) => buffer.offer({
        source: sender.endpoint,
        envelope: this.connectorInvocation(connector, job.invocation),
        accepted,
        stillWaiting: () => job.phase === "emitting"
      }));
    } else {
      for (const sender of senders) this.departures.set(sender.endpoint, (job, resume) => {
        const topic = job.invocation.packet.workload.definition.requestClass;
        const filters = operations.includes("match-subscription");
        const audience = filters ? receivers.filter((receiver2) => receiver2.match === void 0 || receiver2.match === topic) : receivers;
        this.record(
          "Connector selects",
          connector.reference,
          filters ? subscriptionSelection(topic, audience.length, receivers) : `${audience.length} receiving attachment(s)`,
          this.connectorInvocation(connector, job.invocation)
        );
        for (const receiver2 of audience) {
          const delivery2 = this.connectorInvocation(connector, job.invocation);
          this.transfer(
            sender.endpoint,
            receiver2.endpoint,
            delivery2,
            settings.delayMs,
            () => this.deliverConnector(receiver2.endpoint, delivery2)
          );
        }
        resume();
      });
    }
  }
  mountConnectorBuffer(connector, receivers) {
    const { operations, settings } = connector;
    const polling = operations.includes("poll-ready");
    const targets = receivers.map((binding) => ({ endpoint: binding.endpoint, instance: this.targetInstance(binding.endpoint) }));
    let current = targets[0];
    let last = -1;
    const transfer = (source, invocation2, after) => {
      if (!operations.includes("choose-ready")) {
        this.transfer(source, current.endpoint, invocation2, settings.delayMs, after);
        return;
      }
      const choose = () => {
        for (let offset = 1; offset <= targets.length; offset += 1) {
          const index = (last + offset) % targets.length;
          const offered = targets[index];
          if (!offered.instance.canAccept()) continue;
          current = offered;
          last = index;
          this.record("Connector selects consumer", connector.reference, `Selected ${offered.endpoint}`, invocation2);
          this.transfer(source, offered.endpoint, invocation2, 0, after, { immediate: true });
          return;
        }
        this.record("Connector waiting", connector.reference, "No attached consumer can admit the head offer", invocation2);
        this.schedule(this.now + settings.retryMs, 3 /* Delivery */, choose);
      };
      this.schedule(this.now + settings.delayMs, 3 /* Delivery */, choose);
    };
    const buffer = new ConnectorBuffer(connector.settings, {
      transfer,
      schedule: (delay, action) => this.schedule(this.now + delay, 3 /* Delivery */, action),
      receiverReady: () => current.instance.canAccept(),
      deliver: (invocation2) => this.deliverConnector(current.endpoint, invocation2),
      trace: (event, invocation2, detail) => this.record(event, connector.reference, detail, invocation2),
      reject: (invocation2) => this.rejectConnector("Connector rejected", connector, "The waiting buffer is full", invocation2)
    }, polling);
    if (!polling) {
      const host = current.instance.host.definition.id;
      const buffers = this.buffersByHost.get(host) ?? [];
      buffers.push(buffer);
      this.buffersByHost.set(host, buffers);
    }
    return buffer;
  }
  notifyConnectorBuffers(host) {
    for (const buffer of this.buffersByHost.get(host.definition.id) ?? []) buffer.receiverChanged();
  }
  connectorInvocation(connector, parent) {
    return this.createInvocation(parent.packet, parent, `connector-instance:${connector.reference}`);
  }
  deliverConnector(address, invocation2) {
    this.record("Connector delivery", address, "Receiving attachment offered the event", invocation2);
    this.admit(address, invocation2);
  }
  rejectConnector(event, connector, reason, invocation2) {
    if (invocation2.packet.cohort) invocation2.packet.workload.counts.rejected += 1;
    this.record(event, connector.reference, reason, invocation2, "rejected");
  }
  sendCall(connector, callee, response, source, returning, caller, resume) {
    const { settings } = connector;
    const request = this.connectorInvocation(connector, caller.invocation);
    const ticket = {
      connector,
      caller,
      returning,
      epoch: caller.instance.host.epoch,
      response: response.endpoint,
      continueCaller: settings.blocking ? resume : () => {
      },
      replyStarted: false,
      settled: false
    };
    request.call = ticket;
    this.record("Connector request", callee.endpoint, `Called from ${source}`, request);
    this.schedule(this.now + settings.timeoutMs, 4 /* Timeout */, () => this.failCall(ticket, "Connector timeout", "No matching reply reached the caller before the deadline", request));
    this.transfer(source, callee.endpoint, request, settings.delayMs, () => {
      if (ticket.settled) return;
      this.admit(callee.endpoint, request, (status) => {
        if (status !== "completed" && !ticket.replyStarted) {
          this.transmit(callee.endpoint, source, null, () => this.failCall(ticket, "Connector call failed", `The callee invocation was ${status}`, request, status), request);
        }
      });
    }, { messageKind: "call", blocking: settings.blocking });
    if (!settings.blocking) resume();
  }
  callerAlive(ticket) {
    const { host } = ticket.caller.instance;
    return host.up && host.epoch === ticket.epoch;
  }
  failCall(ticket, event, reason, invocation2, calleeStatus) {
    if (ticket.settled) return;
    ticket.settled = true;
    if (!this.callerAlive(ticket)) return;
    if (calleeStatus) this.record(event, ticket.connector.reference, reason, invocation2, calleeStatus);
    else this.rejectConnector(event, ticket.connector, reason, invocation2);
    ticket.continueCaller();
  }
  matchCallReply(connector, source, invocation2) {
    const ticket = invocation2.call;
    if (!ticket || ticket.connector !== connector || ticket.response !== source || ticket.settled || ticket.replyStarted) {
      this.record(
        "Connector reply ignored",
        connector.reference,
        "This event has no outstanding matching invocation",
        this.connectorInvocation(connector, invocation2)
      );
      return;
    }
    ticket.replyStarted = true;
    const target = ticket.returning.endpoint;
    const reply = this.connectorInvocation(connector, invocation2);
    reply.call = ticket.caller.invocation.call;
    this.transfer(
      source,
      target,
      reply,
      connector.settings.replyDelayMs,
      () => this.returnCall(ticket, source, target, reply),
      { messageKind: false }
    );
  }
  returnCall(ticket, source, address, invocation2) {
    if (ticket.settled) return;
    ticket.settled = true;
    if (!this.callerAlive(ticket)) {
      this.record("Connector reply lost", address, "The originating caller is no longer available", invocation2, "aborted");
      return;
    }
    this.record("Connector return", address, "Reply matched the originating call", invocation2);
    if (invocation2.packet.sequence) this.recordMessage(invocation2, {
      kind: "return",
      from: source,
      to: address,
      event: this.options.network.ports.get(source).event,
      sentAtMs: invocation2.createdAtMs,
      connection: invocation2.definition
    });
    if (ticket.caller.phase === "finished") this.admit(address, invocation2);
    else (ticket.caller.returns ??= []).push({ address, invocation: invocation2 });
    ticket.continueCaller();
  }
  send(links, parent, resume) {
    const first = links[0];
    const protocol2 = connectorProtocols[first.mode];
    if (protocol2.recipients === "policy") {
      const controller = this.controllers.get(first.from);
      const sentAtMs = this.now;
      const decisionTime = sentAtMs + (controller.definition.implicit ? first.delayMs : 0);
      this.schedule(decisionTime, 3 /* Delivery */, () => this.dispatch(controller, parent, sentAtMs, resume));
      return;
    }
    const recipients = protocol2.recipients === "one" ? [first] : links;
    let awaitingRelease = recipients.length;
    for (const link of recipients) {
      const sent = this.createInvocation(parent.packet, parent, link.id);
      this.offer(link, sent, protocol2, () => {
        awaitingRelease -= 1;
        if (awaitingRelease === 0) resume();
      });
    }
  }
  offer(link, invocation2, protocol2, release2) {
    const blocking = protocol2.release === "terminal";
    const settle = blocking ? (status) => {
      const sentAtMs = this.now;
      this.transmit(link.to, link.from, null, () => {
        if (invocation2.packet.sequence) this.recordMessage(invocation2, {
          kind: "return",
          from: link.to,
          to: link.from,
          event: `Settlement (${status})`,
          sentAtMs,
          connection: link.id
        });
        if (status !== "completed") this.record("Call failed", link.id, "The caller can continue", invocation2);
        release2();
      }, invocation2);
    } : void 0;
    this.record("Offer", link.to, blocking ? "Blocking call sent" : "Queued handoff sent", invocation2);
    this.transfer(
      link.from,
      link.to,
      invocation2,
      link.delayMs,
      () => this.admit(link.to, invocation2, settle),
      { messageKind: blocking ? "call" : "async", ...blocking && { blocking }, onHandoff: blocking ? void 0 : release2 }
    );
  }
  dispatch(controller, parent, sentAtMs, release2) {
    const { id: id2, output, implicit, definition } = controller.definition;
    const invocation2 = this.createInvocation(parent.packet, parent, id2);
    const explain = this.options.replication === 0 && this.trace.length < MAX_TRACE_ENTRIES;
    let evidence;
    const selected = controller.policy.choose(
      controller.targets(this.now, explain),
      invocation2.id,
      controller.random,
      explain ? (decision) => {
        evidence = decision;
      } : void 0
    );
    this.record("Routing decision", output, selected ? `Selected ${selected.id}` : "No destination selected", invocation2, void 0, evidence);
    if (!selected) {
      this.reject(output, invocation2, "The routing policy had no eligible destination");
      release2();
      return;
    }
    const { link } = controller.bindings.find((binding) => binding.link.to === selected.id);
    const sent = { ...invocation2, definition: link.id };
    this.record("Dispatched", link.to, `Connection ${link.id}`, sent);
    const settle = definition.onSettle?.length ? this.routeSettlement(controller, link.to, invocation2) : void 0;
    const deliver = () => this.admit(link.to, sent, settle);
    this.transfer(link.from, link.to, sent, implicit ? 0 : link.delayMs, deliver, { immediate: implicit, onHandoff: release2, sentAtMs });
  }
  routeSettlement(controller, from, invocation2) {
    const { host } = controller.owner;
    const epoch = host.epoch;
    const delay = controller.definition.telemetry.terminalDelayMs ?? 0;
    return (status) => this.schedule(this.now + delay, 2 /* Terminal */, () => this.transmit(from, controller.definition.output, null, () => {
      if (!host.up || host.epoch !== epoch) return;
      controller.policy.settle(invocation2.id);
      this.record("Routing feedback", controller.definition.output, `Offer settled as ${status}`, invocation2);
    }, invocation2));
  }
};
function unreachableOutputs(model, summaries, reachable) {
  const definitions = new Map(model.workloads.map((workload) => [workload.id, workload]));
  const unreachable = [];
  for (const summary of summaries) {
    const { id: workloadId, target, completion, requestClass } = definitions.get(summary.id);
    const hasPath = (output) => reachable(target, output, () => true, requestClass);
    if (summary.arrivals && !summary.observed && !hasPath(completion)) unreachable.push({ workloadId });
    for (const { id: id2, output, applicable, observed } of summary.observations ?? []) {
      if (applicable && !observed && !hasPath(output)) unreachable.push({ workloadId, milestoneId: id2 });
    }
  }
  return unreachable;
}
function simulate(model, elaborated, namedConnectors, network, origins) {
  const { model: executable, controllers } = elaborated;
  const topology = compile(executable);
  const reachable = compileReachability(executable, namedConnectors, network);
  const transport = { specification: network, ports: physicalPorts(executable) };
  const measurements = new Measurements(executable);
  const executions = new ExecutionRecorder(executable, origins);
  const { experiment } = executable;
  let processedEvents = 0;
  let trace = [];
  let traceTruncated = false;
  const networkSamples = [];
  for (let replication = 0; replication < experiment.replications; replication += 1) {
    const run = new SimulationRun(executable, topology, {
      replication,
      measurements,
      executions,
      reachable,
      controllers,
      namedConnectors,
      network: transport,
      eventLimit: MAX_EVENTS - processedEvents
    });
    run.run();
    networkSamples.push(run.networkSamples());
    processedEvents += run.scheduledEvents;
    if (replication === 0) ({ trace, traceTruncated } = run);
  }
  const simulated = measurements.summary();
  if (executable.networkLinks !== void 0) simulated.network = summarizeNetwork(
    network,
    { start: experiment.observationStartMs ?? 0, end: experiment.observationEndMs ?? experiment.horizonMs },
    networkSamples
  );
  const unreachable = unreachableOutputs(executable, simulated.workloads, reachable);
  return {
    experiment: { ...experiment },
    exact: analyzeExact(model),
    simulated,
    trace,
    traceTruncated,
    processedEvents,
    executionSequences: executions.result(),
    ...unreachable.length > 0 && { unreachableOutputs: unreachable }
  };
}

// js/architecture-studio/definitions.ts
var priorityOrder = [0 /* HostState */, 1 /* ServiceFinish */, 2 /* Terminal */, 3 /* Delivery */, 4 /* Timeout */].map((priority) => EventPriority[priority]);
var kernelAxioms = {
  calendar: { title: "Event calendar", definition: "Run the earliest scheduled event. Break ties by priority and insertion order.", priorityOrder },
  admission: { title: "Finite queue admission", definition: "An up host admits a request that can start immediately or has a free waiting place. The earliest eligible queued job gets the next free lane." },
  execution: { title: "Service on a processor lane", definition: "An admitted handler holds its logical instance. Its selected service duration occupies one host lane. Release the lane before processing emissions." },
  state: { title: "Local state transition", definition: "Prefer a guard matching state and request class, then state, class, and the default. Commit the next state at service completion." },
  timer: { title: "Local timer", definition: "Schedule admission to a local input with the same request identity. The host epoch invalidates timers left behind by a failure." },
  draw: { title: "Seeded draw", definition: "Take the next draw on the named replication stream. For authored alternatives, use the draw to select one positive-weight interval." },
  offer: { title: "Typed offer and terminal status", definition: "Carry the request and a new invocation linked to its parent. Record admission and return completion, rejection, or abortion." },
  "fifo-buffer": { title: "Finite FIFO transfer buffer", definition: "One active transfer is separate from the finite waiting places. Admit or release waiting offers in their arrival order." },
  "call-identity": { title: "Correlated invocation context", definition: "Give an offer a fresh invocation ID. A descendant inherits the current call context unless it starts a new call; the matching return restores the caller\u2019s context." },
  "topic-match": { title: "Exact topic match", definition: "A subscriber match equals the offered workload request class. An omitted selector accepts every class." },
  "request-set": { title: "Request-keyed set insertion", definition: "Track a set of branch endpoints and their first invocation IDs for each original request, local connector occurrence and receiver uptime epoch. Repeated insertion of the same endpoint leaves the set unchanged." },
  "set-complete": { title: "All required members present", definition: "The first insertion that completes the required set of distinct branches enables one continuation. Partial sets wait." },
  "network-route": { title: "Fixed physical route", definition: "Each inter-device transfer needs a directed path. For each payload size choose the path of least unloaded serialization and propagation delay. A down forwarding device holds its link FIFO until repair. Colocated ports need no physical link." },
  "network-serialization": { title: "Directional FIFO serialization", definition: "A physical direction serializes one payload at a time; the lane is free after bytes are sent. Propagation follows serialization. A later hop starts only after receipt of the whole payload." },
  fault: { title: "Physical host failure and repair", definition: "An alternating host up/down process controls all its placed instances. Failure aborts jobs. Repair reinitializes the local state." },
  energy: { title: "Power integral", definition: "Integrate each host once using down power or base power plus incremental occupied-lane power." },
  workload: { title: "Open workload boundary", definition: "Inject once, periodically or after exponential interarrival gaps. Associate descendants with the injected request and its observation criteria." },
  "milestone-observation": { title: "Correlated output observation", definition: "Count only applicable offered requests. Time the first actual emission at the named output. Later matching emissions increment duplicates. An offered request enters the deadline denominator only when its deadline is within the experiment horizon." },
  telemetry: { title: "Routing observations", definition: "A blind controller uses membership. An ideal live probe reads the current host and queue. Sampled reports and terminal receipts traverse the return network as zero-payload control frames, with their configured additional delay." },
  "graph-members": { title: "Resolve an authored graph member", definition: "Resolve one member identifier within its containing assembly. A child assembly is one member at that boundary and exposes its declared ports." },
  "host-placement": { title: "Resolve physical placement", definition: "Resolve each executable leaf\u2019s host through its enclosing occurrence bindings. Two leaves with the same resulting host ID use one physical device." },
  "graph-binding": { title: "Read a directed binding", definition: "Resolve the source output and destination input of one connection. Read its connector mode from that binding." },
  "graph-path": { title: "Directed path", definition: "Reach a vertex by following zero or more outgoing edges in the specified subgraph." },
  "graph-copy": { title: "Copy a model record", definition: "Copy its fields into a new record with an unused identifier and the supplied replacement fields." },
  "graph-update": { title: "Set a model field", definition: "Replace the named field of a record on the edited snapshot with the specified value." },
  "compare-evidence": { title: "Compare observations", definition: "Compare eligible measurements of the chosen statistic between runs. Missing measurements are unavailable." }
};
var routerAxioms = {
  filter: { title: "Filter candidates", definition: "Retain candidates that satisfy the named predicate in the supplied snapshot." },
  rotate: { title: "Rotate candidates", definition: "Start just after the stored last selection in the bound role order." },
  minimize: { title: "Retain minimum-score candidates", definition: "Retain every candidate at the least score in its current order. Missing observations score as infinity." },
  first: { title: "Choose the first candidate", definition: "Select the first retained candidate. An empty set makes no offer." },
  random: { title: "Draw a candidate", definition: "Select from the retained candidates using equal weights or the supplied positive weights and a named seeded draw." },
  advance: { title: "Record cursor position", definition: "Set the named cursor to the selected role." },
  reserve: { title: "Record an outstanding invocation", definition: "Record an offer under its fresh invocation ID and add one to that role\u2019s outstanding count." },
  release: { title: "Settle an outstanding invocation", definition: "Remove the matching invocation once when a terminal receipt arrives." }
};
function routingChildren(definition) {
  const operations = [...definition.steps, ...definition.onChoose ?? [], ...definition.onSettle ?? []];
  return [...new Set(operations.map(({ op }) => `axiom:routing:${op}`)), "axiom:telemetry", "axiom:offer"];
}
var rulePrimitives = {
  "allow-routes": ["axiom:graph-members", "axiom:graph-binding"],
  "require-binding": ["axiom:graph-members", "axiom:graph-binding"],
  "require-path": ["axiom:graph-members", "axiom:graph-path"],
  "host-placement": ["axiom:graph-members", "axiom:host-placement"],
  "handler-pair": ["axiom:graph-members", "axiom:state", "axiom:execution"],
  "distinct-types": ["axiom:graph-members"],
  "acyclic": ["axiom:graph-path"],
  "instance-exists": ["axiom:graph-members"],
  "point-bindings-only": ["axiom:graph-members", "axiom:graph-binding"],
  "compatible-replica-ingress": ["axiom:graph-members", "axiom:graph-binding", "protocol:dispatch"],
  "valid-replica-placement": ["axiom:graph-members", "axiom:fault"],
  "no-self-binding": ["axiom:graph-binding"],
  "valid-capacity": ["axiom:graph-members", "axiom:admission"],
  "blocking-branch": ["axiom:graph-binding", "protocol:call"],
  "observation-exists": ["axiom:graph-members", "axiom:workload"],
  "copy-instances": ["axiom:graph-copy", "axiom:draw"],
  "copy-outgoing-bindings": ["axiom:graph-copy", "axiom:graph-binding"],
  "set-dispatch-mode": ["axiom:graph-update", "protocol:dispatch"],
  "copy-dispatch-bindings": ["axiom:graph-copy", "axiom:graph-binding", "protocol:dispatch"],
  "set-waiting-capacity": ["axiom:graph-update", "axiom:admission"],
  "replace-connection-mode": ["axiom:graph-update", "axiom:graph-binding"]
};
var connectorSteps = {
  "collect-branch": { description: "On arrival at the receiver, insert this sender and its invocation ID into the set for the original request. The set is volatile across receiver failures.", primitives: ["request-set", "workload", "fault"] },
  "release-complete": { description: "When the original has a completion from every attached branch, offer its single continuation and retain all contributing invocation IDs in the trace.", primitives: ["set-complete", "graph-binding", "offer"] },
  "select-all": { description: "Select every bound receiving attachment for the emitted event.", primitives: ["graph-binding"] },
  "match-subscription": { description: "Select every receiving attachment whose static subscription accepts the event topic. The publisher continues independently.", primitives: ["graph-binding", "topic-match"] },
  "enqueue-fifo": { description: "Enqueue by arrival order. When capacity is exhausted, drop the new offer or block its sender until there is a waiting place, according to the instance setting.", primitives: ["fifo-buffer", "offer"] },
  transfer: { description: "Schedule delivery after the declared transfer time. Each delivery uses a fresh causal invocation of the receiving input.", primitives: ["calendar", "offer", "admission"] },
  "notify-ready": { description: "If a pipe cannot deliver its transferred head, retry when receiver capacity becomes available.", primitives: ["calendar", "admission", "fifo-buffer"] },
  "poll-ready": { description: "Keep a queued message at the head and check the receiver again after each declared retry interval until admitted.", primitives: ["calendar", "admission", "fifo-buffer"] },
  "choose-ready": { description: "Visit attached consumers in order from the last selection. After the head offer\u2019s configured delay, select the first consumer with admission space. Retry after the polling interval when none can accept. A started transfer keeps its choice.", primitives: ["calendar", "admission", "fifo-buffer"] },
  "open-call": { description: "Bind the invoking member\u2019s return port to this request. Make a timed offer to the callee. A blocking caller holds its logical instance meanwhile.", primitives: ["call-identity", "offer", "calendar"] },
  "match-reply": { description: "Accept the first causally matching event emitted on the callee\u2019s declared reply port. Send it only to the caller on this invocation.", primitives: ["call-identity", "offer", "calendar"] },
  "settle-call": { description: "Release a blocking caller on return delivery, callee failure, or a timeout. A typed return becomes a receiving invocation after the original caller can finish.", primitives: ["call-identity", "offer", "calendar", "admission"] }
};
function addNamedType(type, add) {
  const root = `connector-type:${type.id}`;
  const roles = type.roles.map((role2) => {
    const id2 = `${root}:role:${role2.id}`;
    add(id2, "port", `${role2.id} \xB7 ${role2.direction} \xB7 ${role2.event}`, role2, ["axiom:graph-binding", "axiom:offer"]);
    return id2;
  });
  const protocol2 = namedConnectorProtocols[type.kind];
  add(root, "connector-type", `${type.id} \xB7 ${protocol2.label}`, type, [...roles, `named-protocol:${type.kind}`], true);
}
function addNamedInstance(root, connector, add, memberLink, context, atRoot = false) {
  const type = `connector-type:${connector.type}`;
  const attachments = connector.attachments.map((attachment, index) => {
    const id2 = `${root}:attachment:${index}`;
    add(
      id2,
      "attachment",
      `${attachment.role} \xB7 ${attachment.endpoint}`,
      attachment,
      [memberLink(attachment.endpoint), `${type}:role:${attachment.role}`, "axiom:graph-binding"]
    );
    return id2;
  });
  add(root, "connector-instance", `${connector.id} \xB7 ${connector.type}`, connector, [type, ...attachments, ...context], atRoot);
}
var observationId = (workload, observation) => `workload:${workload}:observation:${observation}`;
function addAssemblyDefinition(template2, add) {
  const root = `assembly-definition:${template2.id}`;
  const members = /* @__PURE__ */ new Map();
  const children = [];
  const addChild = (name, kind2, title, data, links) => {
    const id2 = `${root}:${kind2}:${name}`;
    add(id2, kind2, title, data, links);
    children.push(id2);
    return id2;
  };
  for (const role2 of template2.hostRoles) addChild(role2, "host-role", `${role2} \xB7 host role`, { role: role2 }, ["axiom:graph-members"]);
  for (const member of template2.instances) {
    const id2 = addChild(member.id, "instance", member.id, member, [`component:${member.type}`, `${root}:host-role:${member.host}`]);
    members.set(member.id, id2);
  }
  for (const member of template2.assemblies ?? []) {
    const id2 = addChild(
      member.id,
      "assembly",
      member.id,
      member,
      [`assembly-definition:${member.definition}`, ...Object.values(member.hosts).map((role2) => `${root}:host-role:${role2}`)]
    );
    members.set(member.id, id2);
  }
  const memberOf = (endpoint) => members.get(endpoint.split(".")[0]);
  for (const port of [...template2.inputs, ...template2.outputs]) {
    addChild(port.id, "port", `${port.id} \xB7 ${port.event}`, port, [memberOf("to" in port ? port.to : port.from), "axiom:offer"]);
  }
  for (const wire of template2.connections) {
    addChild(wire.id, "connection", wire.id, wire, [memberOf(wire.from), memberOf(wire.to), `protocol:${wire.mode}`]);
  }
  for (const connector of template2.connectorInstances ?? []) {
    const id2 = `${root}:connector-instance:${connector.id}`;
    addNamedInstance(id2, connector, add, memberOf, []);
    children.push(id2);
  }
  add(root, "assembly-definition", `Library definition \xB7 ${template2.label ?? template2.id}`, template2, children, true);
}
function buildDefinitionGraph(elaborated, authored) {
  const { model, controllers } = elaborated;
  const network = new PhysicalNetwork(model.networkLinks, model.eventSizes);
  const networkPorts = physicalPorts(model);
  function transit(from, to, control = false) {
    return physicalRoute(network, networkPorts, from, to, control)?.map((hop) => `network-link:${hop.id}`) ?? [];
  }
  const index = /* @__PURE__ */ new Map();
  const roots = [];
  const add = (id2, kind2, title, data, children, root = false) => {
    index.set(id2, { id: id2, kind: kind2, title, data, children: [...new Set(children)] });
    if (root) roots.push(id2);
  };
  const applied = /* @__PURE__ */ new Map();
  const editKinds = { instances: "instance", connections: "connection", types: "component" };
  for (const application of elaborated.applications) {
    const key = `tactic-application:${application.id}`;
    const affected = application.edits.map((edit) => `${editKinds[edit.collection]}:${edit.id}`);
    add(
      key,
      "tactic-application",
      `Applied ${tacticDefinitions[application.request.id].label.toLowerCase()} \xB7 ${application.id}`,
      application,
      [`tactic:${application.request.id}`, ...affected],
      true
    );
    for (const id2 of new Set(affected)) applied.set(id2, [...applied.get(id2) ?? [], key]);
  }
  const ruleNodes = (owner2, kind2, rules) => rules.map((rule, position) => {
    const id2 = `${owner2}:${kind2}:${rule.id ?? position}`;
    const primitives = [...rulePrimitives[rule.kind]];
    if (rule.kind === "replace-connection-mode" && "mode" in rule) primitives.push(`protocol:${rule.mode}`);
    add(id2, kind2, (rule.id ?? rule.kind).replaceAll("-", " "), rule, primitives);
    return id2;
  });
  for (const [id2, entry] of Object.entries(kernelAxioms)) add(`axiom:${id2}`, "axiom", entry.title, entry, []);
  for (const [id2, entry] of Object.entries(routerAxioms)) {
    add(`axiom:routing:${id2}`, "axiom", entry.title, entry, id2 === "random" ? ["axiom:draw"] : []);
  }
  for (const [mode, protocol2] of Object.entries(connectorProtocols)) {
    add(`protocol:${mode}`, "protocol", `${mode} connector protocol`, protocol2, ["axiom:offer", "axiom:admission", "axiom:calendar"], true);
  }
  for (const [operation, step] of Object.entries(connectorSteps)) {
    add(
      `connector-operation:${operation}`,
      "connector-operation",
      operation.replaceAll("-", " "),
      step,
      step.primitives.map((primitive) => `axiom:${primitive}`)
    );
  }
  for (const [kind2, protocol2] of Object.entries(namedConnectorProtocols)) {
    add(
      `named-protocol:${kind2}`,
      "protocol",
      `${protocol2.label} protocol`,
      protocol2,
      protocol2.operations.map((operation) => `connector-operation:${operation}`),
      true
    );
  }
  for (const type of authored.connectorTypes ?? []) addNamedType(type, add);
  for (const [name, definition] of Object.entries(routingLibrary)) {
    add(`library:${name}`, "routing", name.replaceAll("-", " "), definition, routingChildren(definition), true);
  }
  for (const route2 of controllers) add(route2.id, "routing", `Routing at ${route2.output}`, route2, routingChildren(route2.definition));
  for (const type of model.types) {
    const key = `component:${type.id}`;
    add(
      key,
      "component",
      `${type.id} behavior`,
      type,
      [
        "axiom:state",
        "axiom:execution",
        "axiom:timer",
        "axiom:draw",
        ...applied.get(key) ?? [],
        ...controllers.filter((route2) => route2.type === type.id).map((route2) => route2.id)
      ],
      true
    );
  }
  const { occurrences, assemblySourceMap } = elaborated;
  for (const instance of model.instances) {
    const key = `instance:${instance.id}`;
    const source = assemblySourceMap.instances[instance.id];
    const containingAssembly = source?.scope.length ? [`assembly:${source.scope.join("/")}`] : [];
    const original = source?.generated ? [`instance:${source.generated.sourceId}`] : [];
    add(
      key,
      "instance",
      instance.id,
      { ...instance, ...source && { source } },
      [
        `component:${instance.type}`,
        `host:${instance.host}`,
        ...containingAssembly,
        ...original,
        ...applied.get(key) ?? [],
        ...controllers.filter((route2) => route2.instance === instance.id).map((route2) => route2.id)
      ],
      !containingAssembly.length
    );
  }
  for (const host of model.hosts) add(`host:${host.id}`, "host", `${host.id} host`, host, ["axiom:fault", "axiom:energy", "axiom:admission"]);
  for (const link of model.networkLinks ?? []) {
    add(
      `network-link:${link.id}`,
      "network-link",
      `${link.id} \xB7 physical link`,
      link,
      [`host:${link.from}`, `host:${link.to}`, "axiom:network-route", "axiom:network-serialization"],
      true
    );
  }
  for (const connection of model.connections) {
    const key = `connection:${connection.id}`;
    const route2 = `route:${connection.from}`;
    const source = assemblySourceMap.connections[connection.id];
    const containingAssembly = source?.scope.length ? [`assembly:${source.scope.join("/")}`] : [];
    const original = source?.generated ? [`connection:${source.generated.sourceId}`] : [];
    const returning = connectionControl(connection, controllers.find((item) => item.output === connection.from));
    add(
      key,
      "connection",
      connection.id,
      { ...connection, ...source && { source } },
      [
        `protocol:${connection.mode}`,
        `instance:${connection.from.split(".")[0]}`,
        `instance:${connection.to.split(".")[0]}`,
        ...transit(connection.from, connection.to),
        ...returning ? transit(connection.to, connection.from, true) : [],
        ...containingAssembly,
        ...original,
        ...applied.get(key) ?? [],
        ...index.has(route2) ? [route2] : []
      ],
      !containingAssembly.length
    );
  }
  const authoredWorkloads = new Map(authored.workloads.map((workload) => [workload.id, workload]));
  for (const workload of model.workloads) {
    const source = authoredWorkloads.get(workload.id);
    const observations = (workload.observations ?? []).map((observation) => {
      const id2 = observationId(workload.id, observation.id);
      const output = source?.observations?.find((item) => item.id === observation.id)?.output ?? observation.output;
      const resolution = output !== observation.output ? { resolvedOutput: observation.output } : {};
      add(
        id2,
        "observation",
        `${observation.id} \xB7 ${output}`,
        { ...observation, output, ...resolution, deadlineMs: observation.deadlineMs ?? workload.deadlineMs },
        ["axiom:workload", "axiom:milestone-observation", `instance:${observation.output.split(".")[0]}`]
      );
      return id2;
    });
    add(
      `workload:${workload.id}`,
      "workload",
      `${workload.id} workload`,
      workload,
      ["axiom:workload", `instance:${workload.target.split(".")[0]}`, `instance:${workload.completion.split(".")[0]}`, ...observations],
      true
    );
  }
  for (const [id2, definition] of Object.entries(styleProfiles)) {
    const key = `style:${id2}`;
    add(key, "style", definition.label, definition, ruleNodes(key, "constraint", definition.rules), true);
  }
  for (const [id2, definition] of Object.entries(tacticDefinitions)) {
    const key = `tactic:${id2}`;
    const effects = definition.consequences.map((consequence, position) => {
      const effect = `${key}:consequence:${position}`;
      add(effect, "consequence", consequence.metric.replaceAll("-", " "), consequence, ["axiom:compare-evidence"]);
      return effect;
    });
    add(key, "tactic", definition.label, definition, [
      ...ruleNodes(key, "constraint", definition.applicability),
      ...ruleNodes(key, "rewrite", definition.operations),
      ...effects
    ], true);
  }
  const templates = new Map(authored.assemblyLibrary?.map((template2) => [template2.id, template2]) ?? []);
  for (const template2 of templates.values()) addAssemblyDefinition(template2, add);
  const byScope = new Map(occurrences.map((occurrence) => [occurrence.id, occurrence]));
  const namedByScope = /* @__PURE__ */ new Map();
  for (const connector of elaborated.namedConnectors) {
    const scope = connector.scope.join("/");
    const occurrence = byScope.get(scope);
    const id2 = `connector-instance:${connector.reference}`;
    const context = occurrence ? [`assembly-definition:${occurrence.definition}:connector-instance:${connector.id}`] : [];
    const links = namedTransportLegs(connector).flatMap(({ from, to, control }) => transit(from.endpoint, to.endpoint, Boolean(control)));
    addNamedInstance(id2, connector, add, (endpoint) => `instance:${endpoint.split(".")[0]}`, [...context, ...links], !scope);
    namedByScope.set(scope, [...namedByScope.get(scope) ?? [], id2]);
  }
  for (const occurrence of occurrences) {
    const id2 = `assembly:${occurrence.id}`;
    const ports = [...occurrence.inputs, ...occurrence.outputs].map((port) => {
      const portId = `${id2}.${port.id}`;
      add(portId, "port", `${port.id} \xB7 ${port.event}`, port, [`instance:${port.address.split(".")[0]}`, "axiom:offer"]);
      return portId;
    });
    const immediate = occurrences.filter((child) => child.scope.length === occurrence.scope.length + 1 && child.id.startsWith(`${occurrence.id}/`));
    const actors = Object.entries(assemblySourceMap.instances).filter(([, source]) => source.scope.join("/") === occurrence.id).map(([name]) => `instance:${name}`);
    const links = Object.entries(assemblySourceMap.connections).filter(([, source]) => source.scope.join("/") === occurrence.id).map(([name]) => `connection:${name}`);
    add(
      id2,
      "assembly",
      `${occurrence.id} \xB7 ${occurrence.label ?? occurrence.definition}`,
      { occurrence, definition: templates.get(occurrence.definition) },
      [
        ...ports,
        ...immediate.map((item) => `assembly:${item.id}`),
        ...actors,
        ...links,
        ...namedByScope.get(occurrence.id) ?? [],
        `assembly-definition:${occurrence.definition}`
      ],
      occurrence.scope.length === 1
    );
  }
  for (const claim of authored.styleClaims ?? []) {
    const children = [`style:${claim.profile}`, `assembly:${claim.inAssembly ?? ""}`].filter((id2) => index.has(id2));
    add(`style-claim:${claim.id}`, "style", `Claim ${claim.id}`, claim, children, true);
  }
  return { roots, nodes: [...index.values()] };
}
function traceDefinitionIds(entry, nodes) {
  const { definition = "", subject, request } = entry;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const observations = request ? entry.observations?.map((observation) => observationId(request.split(":")[0], observation.id)) ?? [] : [];
  const exact = [definition, `connection:${definition}`, `workload:${definition}`, `host:${subject}`, `instance:${subject.split(".")[0]}`, ...observations];
  const linked = exact.filter((id2) => byId.has(id2));
  const applications = linked.flatMap((id2) => byId.get(id2).children.filter((child) => byId.get(child)?.kind === "tactic-application"));
  return [.../* @__PURE__ */ new Set([...linked, ...applications])];
}

// js/architecture-studio/reliability.ts
var MAX_FAULT_DOMAINS = 6;
function hostStates(hosts) {
  const rates = hosts.map((host) => ({ failure: 1 / host.mttfMs, repair: 1 / host.mttrMs }));
  return Array.from({ length: 2 ** hosts.length }, (_, mask) => {
    let stationary = 1;
    const transitions = rates.map(({ failure, repair }, bit) => {
      const up = (mask & 1 << bit) !== 0;
      stationary *= (up ? repair : failure) / (failure + repair);
      return { to: mask ^ 1 << bit, rate: up ? failure : repair };
    });
    return { stationary, transitions };
  });
}
function solve(rows2) {
  const size = rows2.length;
  for (let column = 0; column < size; column += 1) {
    let best = column;
    for (let row2 = column + 1; row2 < size; row2 += 1) {
      if (Math.abs(rows2[row2][column]) > Math.abs(rows2[best][column])) best = row2;
    }
    [rows2[column], rows2[best]] = [rows2[best], rows2[column]];
    const pivot = rows2[column][column];
    if (!Number.isFinite(pivot) || Math.abs(pivot) <= Number.EPSILON * size) return null;
    for (let entry = column; entry <= size; entry += 1) rows2[column][entry] /= pivot;
    for (let row2 = column + 1; row2 < size; row2 += 1) {
      const factor = rows2[row2][column];
      for (let entry = column; entry <= size; entry += 1) rows2[row2][entry] -= factor * rows2[column][entry];
    }
  }
  const solution = new Array(size);
  for (let row2 = size - 1; row2 >= 0; row2 -= 1) {
    let value = rows2[row2][size];
    for (let column = row2 + 1; column < size; column += 1) value -= rows2[row2][column] * solution[column];
    if (!Number.isFinite(value) || value < 0) return null;
    solution[row2] = value;
  }
  return solution;
}
function passageTimes(states, from) {
  const indices = new Map(from.map((state, index) => [state, index]));
  const rows2 = from.map((state, index) => {
    const row2 = new Array(from.length + 1).fill(0);
    row2[index] = 1;
    const transitions = states[state].transitions;
    const total = transitions.reduce((rate, next) => rate + next.rate, 0);
    row2[from.length] = 1 / total;
    for (const next of transitions) {
      const other = indices.get(next.to);
      if (other !== void 0) row2[other] -= next.rate / total;
    }
    return row2;
  });
  const values = solve(rows2);
  return values && new Map(from.map((state, index) => [state, values[index]]));
}
function steadyOutageDuration(states, ready, repair) {
  let entryRate = 0;
  let weightedDuration = 0;
  for (const source of ready) {
    for (const transition of states[source].transitions) {
      const duration2 = repair.get(transition.to);
      if (duration2 === void 0) continue;
      const flux = states[source].stationary * transition.rate;
      entryRate += flux;
      weightedDuration += flux * duration2;
    }
  }
  const mean = weightedDuration / entryRate;
  return Number.isFinite(mean) ? mean : null;
}
function analyzeServiceLaws(model, connectors, network) {
  const faultable = model.hosts.filter((host) => host.mttfMs !== null);
  const absent = { availability: null, mttfMs: null, mttrMs: null };
  if (faultable.length > MAX_FAULT_DOMAINS) {
    return model.workloads.map(({ id: id2 }) => ({ id: id2, ...absent, status: "exceeds-state-limit" }));
  }
  const bits = new Map(faultable.map(({ id: id2 }, bit) => [id2, bit]));
  const reachable = compileReachability(model, connectors, network);
  const states = hostStates(faultable);
  return model.workloads.map(({ id: id2, target, completion, requestClass }) => {
    const ready = [];
    const down = [];
    for (const mask of states.keys()) {
      const up = (host) => {
        const bit = bits.get(host);
        return bit === void 0 || (mask & 1 << bit) !== 0;
      };
      (reachable(target, completion, up, requestClass) ? ready : down).push(mask);
    }
    if (!down.length || !ready.length) {
      return { id: id2, ...absent, availability: down.length ? 0 : 1, status: "calculated" };
    }
    const availability = Math.min(1, ready.reduce((sum, mask) => sum + states[mask].stationary, 0));
    const firstLoss = passageTimes(states, ready);
    const restore = passageTimes(states, down);
    const mttfMs = firstLoss?.get(states.length - 1) ?? null;
    const mttrMs = restore && steadyOutageDuration(states, ready, restore);
    const status = mttfMs === null || mttrMs === null ? "numerically-ill-conditioned" : "calculated";
    return { id: id2, availability, mttfMs, mttrMs, status };
  });
}

// js/architecture-studio/sweep.ts
var MAX_CELLS = 80;
function countReplicas(model, scale) {
  if (!scale) return 1;
  const template2 = model.instances.find((instance) => instance.id === scale.instanceId);
  const ingress = model.connections.find((connection) => connection.id === scale.ingressConnectionId);
  const message = "Choose a single-delivery ingress to the replica template or a dispatch pool of the same component type and input.";
  if (!template2 || !ingress) throw new Error(message);
  const [target, input] = ingress.to.split(".");
  const group = model.connections.filter((connection) => connection.from === ingress.from);
  const compatibleTargets = new Set(model.instances.filter((instance) => instance.type === template2.type).map((instance) => `${instance.id}.${input}`));
  if (target !== template2.id || ingress.mode !== "dispatch" && group.length !== 1 || group.some((connection) => !compatibleTargets.has(connection.to))) throw new Error(message);
  return group.length;
}
function validateSweep(model, sweep) {
  if (!model.workloads.some((workload) => workload.id === sweep.workloadId)) throw new Error("Choose a workload to vary.");
  const replicas = [...new Set(sweep.replicaCounts)];
  const rates = [...new Set(sweep.offeredRates)];
  const policies = sweep.policies?.length ? [...new Set(sweep.policies)] : [null];
  if (!replicas.length || replicas.some((count) => !Number.isSafeInteger(count) || count < 1 || count > 64)) {
    throw new Error("Enter replica counts between 1 and 64.");
  }
  if (!rates.length || rates.some((rate) => !Number.isFinite(rate) || rate <= 0)) {
    throw new Error("Enter positive finite offered rates in requests per second.");
  }
  if (replicas.length * rates.length * policies.length > MAX_CELLS) {
    throw new Error(`Use up to ${MAX_CELLS} experiment cells in one sweep.`);
  }
  if ((replicas.some((count) => count > 1) || policies[0] !== null) && !sweep.scale) {
    throw new Error("Specify the replica template and its ingress connector to vary replicas or routing.");
  }
  const existingReplicas = countReplicas(model, sweep.scale);
  if (Math.min(...replicas) < existingReplicas) {
    throw new Error(`The selected ingress already has ${existingReplicas} replicas. Sweeps add replicas. To test a smaller pool, remove replicas in a separate design.`);
  }
  if (sweep.scale && Math.max(...replicas) - existingReplicas > sweep.scale.hosts.length) {
    throw new Error("Supply one host for each additional replica in the largest configuration.");
  }
  const { minimumOnTimeFraction, maximumP95Ms, minimumCompletionRateFraction } = sweep.targets ?? {};
  for (const target of [minimumOnTimeFraction, minimumCompletionRateFraction]) {
    if (target !== void 0 && (!Number.isFinite(target) || target < 0 || target > 1)) {
      throw new Error("Fraction targets must be between zero and one.");
    }
  }
  if (maximumP95Ms !== void 0 && (!Number.isFinite(maximumP95Ms) || maximumP95Ms < 0)) {
    throw new Error("The latency target must be finite and nonnegative.");
  }
  return { replicas, rates, policies, existingReplicas };
}
function uniqueId(base, existing) {
  const used = new Set(existing);
  const prefix = base.slice(0, 32);
  let index = 1;
  while (used.has(`${prefix}-${index}`)) index += 1;
  return `${prefix}-${index}`;
}
function scaleModel(model, scale, additional) {
  if (!scale || additional === 0) return model;
  const ids = model.instances.map((instance) => instance.id);
  const replicas = scale.hosts.slice(0, additional).map((host) => {
    const id2 = uniqueId(scale.instanceId, ids);
    ids.push(id2);
    return { id: id2, host };
  });
  return planTactic(model, {
    id: "replicate-and-distribute",
    instanceId: scale.instanceId,
    ingressConnectionId: scale.ingressConnectionId,
    replicas,
    requireDistinctHosts: scale.requireDistinctHosts
  }).after;
}
function selectPolicy(model, sourceId, policy) {
  const ingress = model.connections.find((connection) => connection.id === sourceId);
  if (!ingress) throw new Error("The selected ingress connector is missing.");
  const [actorId, output] = ingress.from.split(".");
  const actor = model.instances.find((instance) => instance.id === actorId);
  const original = model.types.find((type2) => type2.id === actor.type);
  const previous = original.routes?.find((route2) => route2.output === output);
  const typeId = uniqueId(`${original.id}-sweep`, model.types.map((type2) => type2.id));
  const type = {
    ...original,
    id: typeId,
    routes: [...(original.routes ?? []).filter((route2) => route2.output !== output), { ...previous, output, policy }]
  };
  return {
    ...model,
    types: [...model.types, type],
    instances: model.instances.map((instance) => instance.id === actorId ? { ...instance, type: typeId } : instance),
    connections: model.connections.map((connection) => connection.from === ingress.from ? { ...connection, mode: "dispatch" } : connection)
  };
}
function compare(evidence, sampling) {
  const { point, minimum, interval, label, uncertainty } = evidence;
  if (point === null) return `${label} has no eligible observations.`;
  if (sampling === "deterministic") return point < minimum ? "missed" : "met";
  if (interval?.low == null || interval.high == null) {
    return uncertainty ?? `${label} has no supported interval across the replications.`;
  }
  if (interval.high < minimum) return "missed";
  if (interval.low >= minimum) return "met";
  return `${label} has a replication interval that crosses the target.`;
}
function classify(row2, workload, targets) {
  const comparisons = [];
  if (targets?.minimumOnTimeFraction !== void 0) {
    comparisons.push({
      label: "On-time completion fraction",
      point: row2.onTimeFraction,
      minimum: targets.minimumOnTimeFraction,
      interval: workload.successfulDeadlineProbability ?? workload.deadlineProbability
    });
  }
  if (targets?.maximumP95Ms !== void 0) {
    comparisons.push({
      label: "95th percentile",
      point: row2.p95Ms === null ? null : -row2.p95Ms,
      minimum: -targets.maximumP95Ms,
      uncertainty: "The observed 95th percentile has no supported population bound."
    });
  }
  if (targets?.minimumCompletionRateFraction !== void 0) {
    const ratio = workload.completionRateFraction;
    comparisons.push({
      label: "Completion rate fraction",
      point: ratio?.mean ?? null,
      minimum: targets.minimumCompletionRateFraction,
      interval: ratio
    });
  }
  if (!comparisons.length) return { status: "no-targets" };
  const outcomes = comparisons.map((evidence) => compare(evidence, row2.sampling));
  if (outcomes.includes("missed")) return { status: "misses-targets" };
  const unresolvedReasons = outcomes.filter((outcome) => outcome !== "met");
  return unresolvedReasons.length ? { status: "unresolved", unresolvedReasons } : { status: "meets-targets" };
}
function measure(model, sweep, settings, analyze) {
  try {
    const experiment = { ...model.experiment, ...sweep.experiment };
    const workloads = model.workloads.map((workload2) => workload2.id === sweep.workloadId ? {
      ...workload2,
      schedule: sweep.schedule ?? "poisson",
      intervalMs: 1e3 / settings.requestsPerSecond,
      untilMs: experiment.observationEndMs ?? experiment.horizonMs
    } : workload2);
    const { simulated } = analyze({ ...model, workloads, experiment });
    const workload = simulated.workloads.find((source) => source.id === sweep.workloadId);
    const row2 = {
      ...settings,
      offeredPerSecond: workload.offeredPerSecond?.mean ?? null,
      throughputPerSecond: workload.throughputPerSecond?.mean ?? null,
      onTimeFraction: (workload.successfulDeadlineProbability ?? workload.deadlineProbability).mean,
      sampling: simulated.sampling,
      p95Evidence: simulated.sampling === "deterministic" ? "deterministic" : "observed-only",
      p95Ms: workload.latency.p95Ms ?? null,
      energyJ: simulated.energyJ.mean,
      observedWindowEnergyJ: simulated.observedWindowEnergyJ.mean,
      rejections: workload.rejected ?? null,
      resources: simulated.hosts.map((host) => ({ id: host.id, utilization: host.utilization?.mean ?? null })),
      status: "unresolved"
    };
    return { ...row2, ...classify(row2, workload, sweep.targets) };
  } catch (error) {
    return {
      ...settings,
      offeredPerSecond: null,
      throughputPerSecond: null,
      onTimeFraction: null,
      p95Ms: null,
      energyJ: null,
      observedWindowEnergyJ: null,
      rejections: null,
      resources: [],
      status: "unresolved",
      error: error instanceof Error ? error.message : "The experiment could not finish."
    };
  }
}
function runSweep(model, sweep, analyze) {
  const { replicas, rates, policies, existingReplicas } = validateSweep(model, sweep);
  const rows2 = [];
  for (const count of replicas) {
    const scaled = scaleModel(model, sweep.scale, count - existingReplicas);
    for (const policy of policies) {
      const candidate = policy ? selectPolicy(scaled, sweep.scale.ingressConnectionId, policy) : scaled;
      for (const requestsPerSecond of rates) {
        rows2.push(measure(candidate, sweep, { replicas: count, requestsPerSecond, policy }, analyze));
      }
    }
  }
  const envelope = replicas.flatMap((count) => policies.map((policy) => {
    const matching = rows2.filter((row2) => row2.replicas === count && row2.policy === policy && row2.status === "meets-targets");
    return { replicas: count, policy, largestObservedRate: matching.length ? Math.max(...matching.map((row2) => row2.requestsPerSecond)) : null };
  }));
  return { workloadId: sweep.workloadId, experiment: { ...model.experiment, ...sweep.experiment }, rows: rows2, envelope };
}

// js/architecture-studio/review-schema.mjs
var field = (key, label, type = "text", required = false) => ({ key, label, type, required });
var reviewSections = {
  modules: { noun: "Module", fields: [
    field("layer", "Logical layer (1 is the base)", "integer"),
    field("uses", "Uses modules", "list"),
    field("parent", "Part of module", "id"),
    field("specializes", "Specializes module", "id"),
    field("realizes", "Component types implemented here", "list"),
    field("file", "Implementation location"),
    field("team", "Responsible team")
  ] },
  scenarios: { noun: "Scenario", fields: [
    field("source", "Source of stimulus", "text", true),
    field("stimulus", "Stimulus", "text", true),
    field("environment", "Environment", "text", true),
    field("artifact", "Affected artifact", "text", true),
    field("response", "Expected response", "text", true),
    field("measure", "Response measure", "text", true),
    field("workload", "Workload for evidence", "workload"),
    field("milestone", "Output milestone", "milestone"),
    field("parent", "Parent utility goal", "id"),
    field("priority", "Stakeholder priority"),
    field("difficulty", "Estimated difficulty")
  ] },
  decisions: { noun: "Decision", fields: [
    field("driver", "Driving quality scenario", "scenario"),
    field("alternatives", "Alternatives considered", "text", true),
    field("choice", "Decision", "text", true),
    field("evidence", "Evidence and assumptions"),
    field("consequences", "Tradeoffs and risks"),
    field("owner", "Decision owner"),
    field("revisit", "When to revisit")
  ] }
};

// js/architecture-studio/architecture-review.ts
var isRecord2 = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value));
var identifier3 = (value) => typeof value === "string" && /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(value);
function reviewIssues(review) {
  if (review === void 0) return [];
  if (!isRecord2(review)) return [{ path: "review", message: "Provide an architecture review record." }];
  const issues = [];
  for (const [section, { fields, noun }] of Object.entries(reviewSections)) {
    const items = review[section];
    if (items === void 0) continue;
    const path2 = `review.${section}`;
    if (!Array.isArray(items) || items.length > 64) {
      issues.push({ path: path2, message: `Use at most 64 records for ${section}.` });
      continue;
    }
    const ids = /* @__PURE__ */ new Set();
    items.forEach((item, index) => {
      const at = `${path2}[${index}]`;
      if (!isRecord2(item) || !identifier3(item.id) || ids.has(item.id)) {
        issues.push({ path: at, message: `Give each ${noun.toLowerCase()} its own identifier.` });
        return;
      }
      ids.add(item.id);
      for (const { key, type, label, required } of fields) {
        const value = item[key];
        if (value === void 0 && !required) continue;
        const valid = type === "list" ? Array.isArray(value) && value.length <= 64 && value.every(identifier3) && new Set(value).size === value.length : type === "integer" ? typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 64 : type === "text" ? typeof value === "string" && value.trim().length > 0 && value.length <= 2e3 : identifier3(value);
        if (!valid) issues.push({ path: `${at}.${key}`, message: `Check \u201C${label}\u201D on ${item.id}.` });
      }
    });
  }
  return issues;
}
function assessArchitectureReview(model) {
  const { modules = [], scenarios = [], decisions = [] } = model.review ?? {};
  const findings = [];
  const add = (section, id2, message) => findings.push({ section, id: id2, message });
  const byId = new Map(modules.map((item) => [item.id, item]));
  const types = new Set(model.types.map((type) => type.id));
  const goals = new Map(scenarios.map((item) => [item.id, item]));
  function checkChain(section, item, items, next, relation) {
    let current = item;
    const visited = /* @__PURE__ */ new Set([item.id]);
    while (current) {
      const target = next(current);
      if (!target) return;
      if (visited.has(target)) return add(section, item.id, `${relation} contains a cycle through ${target}.`);
      visited.add(target);
      current = items.get(target);
      if (!current) return add(section, item.id, `${relation} refers to missing ${target}.`);
    }
  }
  for (const item of modules) {
    checkChain("modules", item, byId, (row2) => row2.parent, "Module decomposition");
    checkChain("modules", item, byId, (row2) => row2.specializes, "Module specialization");
    for (const id2 of item.realizes ?? []) if (!types.has(id2)) add("modules", item.id, `Component type ${id2} is missing from the Library.`);
    for (const id2 of item.uses ?? []) {
      const other = byId.get(id2);
      if (!other) add("modules", item.id, `Module ${id2} is missing.`);
      else if (item.layer !== void 0 && other.layer !== void 0 && !(other.layer === item.layer || other.layer === item.layer - 1)) {
        add("modules", item.id, `${item.id} on layer ${item.layer} uses ${id2} on layer ${other.layer}. Strict layering permits peers and the next layer down.`);
      }
    }
  }
  for (const scenario of scenarios) {
    checkChain("scenarios", scenario, goals, (row2) => row2.parent, "Utility tree");
    const load = model.workloads.find((row2) => row2.id === scenario.workload);
    if (scenario.workload && !load) add("scenarios", scenario.id, `Workload ${scenario.workload} is missing.`);
    else if (scenario.milestone && !load?.observations?.some((row2) => row2.id === scenario.milestone)) {
      add("scenarios", scenario.id, `Choose a workload that observes ${scenario.milestone}.`);
    }
  }
  for (const decision of decisions) {
    if (decision.driver && !goals.has(decision.driver)) add("decisions", decision.id, `Driving scenario ${decision.driver} is missing.`);
  }
  return findings;
}

// js/architecture-studio/capacity.ts
function capacityBounds(demands) {
  const ids = /* @__PURE__ */ new Set();
  const resources = demands.map(({ id: id2, parallelism, visits, demandMs }) => {
    if (!id2 || ids.has(id2) || !Number.isSafeInteger(parallelism) || parallelism < 1 || !Number.isFinite(visits) || visits < 0 || !Number.isFinite(demandMs) || demandMs < 0) {
      throw new Error("Use distinct resource identifiers, positive parallelism, and finite nonnegative visits and demand.");
    }
    ids.add(id2);
    const occupancyMs = demandMs * visits;
    const upperPerSecond = occupancyMs > 0 ? parallelism * 1e3 / occupancyMs : null;
    if (!Number.isFinite(occupancyMs) || upperPerSecond !== null && !Number.isFinite(upperPerSecond)) {
      throw new Error(`The assumed demand for ${id2} exceeds the supported numerical range.`);
    }
    return { id: id2, occupancyMs, upperPerSecond };
  });
  const upper = Math.min(Infinity, ...resources.map((resource) => resource.upperPerSecond ?? Infinity));
  const limiting = resources.filter((resource) => resource.upperPerSecond === upper).map((resource) => resource.id);
  return { resources, upperPerSecond: Number.isFinite(upper) ? upper : null, limiting };
}

// js/architecture-studio/analysis.ts
var ArchitectureModelError = class extends Error {
  issues;
  constructor(issues) {
    const first = issues[0];
    super(`${first.path}: ${first.message}`);
    this.name = "ArchitectureModelError";
    this.issues = issues;
  }
};
function validateArchitecture(model, { forRun = false } = {}) {
  try {
    requireModel(model, forRun);
    return [];
  } catch (error) {
    if (error instanceof ArchitectureModelError) return error.issues;
    throw error;
  }
}
function requireModel(model, forRun = false) {
  if (!model || typeof model !== "object" || !("version" in model) || model.version !== 1) {
    throw new ArchitectureModelError(validateModel(model, { forRun }));
  }
  const authored = model;
  let expansion;
  try {
    expansion = elaborateDesign(authored);
  } catch (error) {
    if (error instanceof AssemblyModelError || error instanceof TacticApplicationError) throw new ArchitectureModelError([...error.issues]);
    throw error;
  }
  const issues = validateModel(expansion.model, { forRun });
  if (issues.length) throw new ArchitectureModelError(issues.map((issue) => authoredModelIssue(issue, expansion)));
  const rules = [...validateRouting(expansion.model), ...styleClaimIssues(authored), ...networkIssues(expansion.model), ...reviewIssues(authored.review)];
  const { active: namedConnectors, issues: connectorIssues } = compileNamedConnectors(authored, expansion, forRun);
  rules.push(...connectorIssues);
  if (rules.length) throw new ArchitectureModelError(rules);
  const executable = expansion.model;
  const network = new PhysicalNetwork(executable.networkLinks, executable.eventSizes);
  if (forRun) {
    const paths = networkPathIssues(network, executable, namedConnectors, expansion.sourceMap.connections);
    if (paths.length) throw new ArchitectureModelError(paths);
  }
  return { ...expansion, namedConnectors, network };
}
function authoredModelIssue(issue, { model, sourceMap }) {
  const match = /^(connections|instances)\[(\d+)\](.*)$/.exec(issue.path);
  let path2 = issue.path;
  if (match) {
    const collection = match[1];
    const record2 = model[collection][Number(match[2])];
    const origin2 = record2 && sourceMap[collection][record2.id];
    if (origin2) path2 = origin2.generated ? origin2.path : origin2.path + match[3];
  }
  const missing = issue.missingHandler;
  if (!missing) return { ...issue, path: path2 };
  const origin = sourceMap.instances[missing.endpoint.split(".")[0]];
  const endpoint = origin ? `${origin.reference}.${missing.portId}` : missing.endpoint;
  return missingHandlerIssue(path2, endpoint, missing.typeId, missing.portId, missing.event);
}
function styleClaimIssues({ styleClaims }) {
  if (styleClaims === void 0) return [];
  if (!Array.isArray(styleClaims) || styleClaims.length > 32) {
    return [{ path: "styleClaims", message: "Enter up to 32 style claims." }];
  }
  const used = /* @__PURE__ */ new Set();
  const issues = [];
  for (const [index, claim] of styleClaims.entries()) {
    const path2 = `styleClaims[${index}]`;
    if (!claim || typeof claim.id !== "string" || !claim.id || used.has(claim.id)) {
      issues.push({ path: `${path2}.id`, message: "Enter a unique style claim identifier." });
      continue;
    }
    used.add(claim.id);
    if (typeof claim.profile !== "string" || !claim.roles || typeof claim.roles !== "object" || Array.isArray(claim.roles) || Object.values(claim.roles).some((ids) => !Array.isArray(ids) || ids.some((id2) => typeof id2 !== "string"))) {
      issues.push({ path: path2, message: "Choose a style profile and list instance identifiers for each role." });
    }
    if (claim.inAssembly !== void 0 && (typeof claim.inAssembly !== "string" || !/^[A-Za-z][A-Za-z0-9_-]{0,39}(\/[A-Za-z][A-Za-z0-9_-]{0,39})*$/.test(claim.inAssembly))) {
      issues.push({ path: `${path2}.inAssembly`, message: "Use an authored assembly occurrence path such as outer/inner." });
    }
    const scope = claim.scope;
    if (scope !== void 0 && !Array.isArray(scope)) {
      if (!scope || typeof scope !== "object" || !("instances" in scope) || !Array.isArray(scope.instances) || scope.boundary !== void 0 && !["open", "closed"].includes(scope.boundary)) {
        issues.push({ path: `${path2}.scope`, message: "Enter instance identifiers and an open or closed boundary." });
      }
    }
  }
  return issues;
}
function parseArchitecture(text) {
  if (typeof text !== "string" || text.length > 512 * 1024) throw new Error("Choose a JSON design smaller than 512 KB.");
  let model;
  try {
    model = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  const issues = validateArchitecture(model);
  if (issues.length) throw new ArchitectureModelError(issues);
  return model;
}
function elaborateArchitecture2(model) {
  const { model: executable, occurrences, sourceMap, applications, namedConnectors } = requireModel(model);
  return { ...elaborateArchitecture(executable), occurrences, assemblySourceMap: sourceMap, applications, namedConnectors };
}
function inspectArchitecture(model) {
  const elaborated = elaborateArchitecture2(model);
  return { ...elaborated, ...buildDefinitionGraph(elaborated, model) };
}
function planTactic2(model, request) {
  try {
    return planAuthoredTactic(model, requireModel(model), request);
  } catch (error) {
    if (error instanceof ArchitectureModelError) throw new TacticApplicationError(error.issues);
    throw error;
  }
}
function analyzeArchitecture(model, options = {}) {
  const experiment = { ...model?.experiment, ...options };
  const snapshot2 = { ...model, experiment };
  const expansion = requireModel(snapshot2, true);
  const result = runExecutable(expansion.model, expansion.namedConnectors, expansion.network, expansion.sourceMap.instances);
  restoreObservationAddresses(result, snapshot2);
  return {
    ...result,
    styles: snapshot2.styleClaims?.flatMap((claim) => evaluateStyleClaim(snapshot2, claim, expansion)) ?? []
  };
}
function restoreObservationAddresses(result, authored) {
  for (const workload of result.simulated.workloads) {
    if (!workload.observations) continue;
    const source = authored.workloads.find((item) => item.id === workload.id);
    for (const observation of workload.observations) {
      const output = source?.observations?.find((item) => item.id === observation.id)?.output;
      if (!output || output === observation.output) continue;
      observation.resolvedOutput = observation.output;
      observation.output = output;
    }
  }
}
function runExecutable(executable, namedConnectors, network, origins) {
  const compiled = elaborateArchitecture(executable);
  const result = simulate(executable, compiled, namedConnectors, network, origins);
  return { ...result, exact: { ...result.exact, services: analyzeServiceLaws(executable, namedConnectors, network) } };
}
function analyzeExactArchitecture(model) {
  const { model: executable, namedConnectors, network } = requireModel(model);
  return { ...analyzeExact(executable), services: analyzeServiceLaws(executable, namedConnectors, network) };
}
function analyzeSweep(model, grid) {
  const { model: executable, namedConnectors, network } = requireModel(model, true);
  return runSweep(executable, grid, (candidate) => {
    const issues = [...validateModel(candidate, { forRun: true }), ...validateRouting(candidate)];
    if (issues.length) throw new ArchitectureModelError(issues);
    const paths = networkPathIssues(network, candidate, namedConnectors);
    if (paths.length) throw new ArchitectureModelError(paths);
    return runExecutable(candidate, namedConnectors, network);
  });
}
export {
  ArchitectureModelError,
  AssemblyModelError,
  TacticApplicationError,
  analyzeArchitecture,
  analyzeExactArchitecture,
  analyzeSweep,
  assessArchitectureReview,
  capacityBounds,
  connectorLegs,
  connectorProtocols,
  createLoadBalancerType,
  elaborateArchitecture2 as elaborateArchitecture,
  elaborateAssemblies,
  evaluateStyleClaim,
  evaluateTacticConsequences,
  inspectArchitecture,
  namedConnectorProtocols,
  parseArchitecture,
  planTactic2 as planTactic,
  routingLibrary,
  styleProfiles,
  tacticDefinitions,
  traceDefinitionIds,
  validateArchitecture
};
