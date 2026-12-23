import {
  diagramAddresses, diagramMembers, diagramScope, diagramSnapshot, diagramType, memberDefinition, stateTransitionId,
} from './diagram-projection.mjs';
import { availabilityViewOf } from './monitoring-filter.mjs';
import { addHost, moveReplica, normalizeOutcomeMass, unusedId } from './diagram-edit-utils.mjs';
import { addHostRole, connectorSiblings, defaultHost } from './diagram-references.mjs';
import {
  addConnectorType, attachConnector, connectorMemberEndpoints, connectorScopeIds, connectorType, placeConnector, requireFreeNamedOutput,
} from './diagram-connectors.mjs';
import { addNetworkLink, addSite, addSiteLink, isNetworkPort, isSitePort, siteNodeId } from './diagram-network.mjs';
import { eventTypeOrder, usesSites } from './analysis.mjs';
import { createComponentKind } from './component-kinds.mjs';
import { parseConnectorChoice, placeCatalogConnector } from './connector-catalog.mjs';
import { convertConnector } from './connector-conversion.mjs';
import { addConnectorElement } from './connector-composition.mjs';
import { elementNodeId } from './diagram-connector-view.mjs';
import { parseWatchdogChoice, watchByConnection, watchComponent } from './watch-edits.mjs';
import { addEventType, setEventTypeParents, withArticle } from './event-type-edits.mjs';

const selectNode = id => ({ select: { kind: 'node', id } });
const selectEdge = id => ({ select: { kind: 'edge', id } });
const viewOfAssembly = assembly => ({ kind: 'topology', assembly });

function lowerInitial(value) {
  return value[0].toLowerCase() + value.slice(1);
}

function placeType(model, scope, type) {
  if (!type) throw new Error('Choose an existing component type.');
  const id = unusedId(lowerInitial(type.id), connectorScopeIds(scope));
  const host = scope.instances.find(item => item.type === type.id)?.host ?? defaultHost(model, scope);
  scope.instances.push({ id, type: type.id, host, queue: 8 });
  return selectNode(`instance:${id}`);
}

function canReachDefinition(model, definition, target, visited = new Set()) {
  if (definition.id === target) return true;
  if (visited.has(definition.id)) return false;
  visited.add(definition.id);
  return (definition.assemblies ?? []).some(item => canReachDefinition(model, memberDefinition(model, item), target, visited));
}

function placeAssembly(model, scope, definition) {
  if (!definition) throw new Error('Choose an existing assembly definition.');
  if (canReachDefinition(model, definition, scope.id)) throw new Error('An assembly cannot contain itself through a chain of definitions.');
  const id = unusedId(lowerInitial(definition.id), connectorScopeIds(scope));
  const similar = scope.assemblies?.find(item => item.definition === definition.id);
  const hosts = Object.fromEntries(definition.hostRoles.map(role => [role, similar?.hosts[role] ?? defaultHost(model, scope)]));
  (scope.assemblies ??= []).push({ id, definition: definition.id, hosts });
  return selectNode(`assembly:${id}`);
}

/** Return the available typed member addresses in an authored scope, monitoring ports included. */
export function diagramEndpoints(model, view, direction) {
  const scope = diagramScope(model, view);
  const { nodes } = diagramSnapshot(model, availabilityViewOf({ kind: 'topology', assembly: view.assembly }));
  return diagramAddresses(scope, nodes).addresses(direction).map(({ address, event }) => ({
    value: address, event, label: `${address} (${event})`,
  }));
}

function addBoundary(model, view, direction) {
  const scope = diagramScope(model, view);
  const list = direction === 'input' ? scope.inputs : scope.outputs;
  const field = direction === 'input' ? 'to' : 'from';
  const candidates = diagramEndpoints(model, view, direction);
  const bound = new Set(list.map(item => item[field]));
  const endpoint = candidates.find(item => !bound.has(item.value)) ?? candidates[0];
  if (!endpoint) throw new Error(`Place a member with an ${direction} port first.`);
  const id = unusedId(direction, [...scope.inputs, ...scope.outputs].map(item => item.id));
  list.push({ id, event: endpoint.event, [field]: endpoint.value });
  return selectNode(`${direction}:${id}`);
}

/** Create a component type of `kindId` and place one component of it, saying both, since the type is new to the design. */
function placeNewType(model, scope, kindId) {
  const type = createComponentKind(model, kindId);
  const placed = placeType(model, scope, type);
  return { ...placed, notice: `Created type ${type.id} and placed ${placed.select.id.slice('instance:'.length)}.` };
}

function addTopology(model, view, toolId) {
  const scope = diagramScope(model, view);
  const [kind, definition] = toolId.split(':');
  if (kind === 'component') return placeNewType(model, scope, 'processor');
  if (kind === 'component-kind') return placeNewType(model, scope, definition);
  if (kind === 'type') return placeType(model, scope, model.types.find(item => item.id === definition));
  if (kind === 'assembly') return placeAssembly(model, scope, model.assemblyLibrary?.find(item => item.id === definition));
  if (kind === 'connector-type') return placeConnector(model, scope, definition);
  if (kind === 'connector-kind') return placeCatalogConnector(model, scope, definition);
  if (view.assembly && (kind === 'input' || kind === 'output')) return addBoundary(model, view, kind);
  throw new Error('Choose a component, assembly, connector or public port from the palette.');
}

function addDeployment(model, view, toolId) {
  if (view.assembly && toolId === 'host-role') {
    const scope = diagramScope(model, view);
    return selectNode(`host-role:${addHostRole(model, scope)}`);
  }
  if (!view.assembly && toolId === 'host') return selectNode(`host:${addHost(model)}`);
  if (!view.assembly && toolId === 'site' && usesSites(model)) return selectNode(siteNodeId(addSite(model)));
  throw new Error('Choose a resource from the palette.');
}

function preferredBoundary(endpoints, occupied, linked) {
  const members = new Set([...linked].map(address => address.split('.')[0]));
  const open = endpoints.filter(({ value }) => !occupied.has(value));
  return (open.find(({ value }) => members.has(value.split('.')[0])) ?? open[0] ?? endpoints[0])?.value;
}

function addWorkload(model, view, toolId) {
  if (toolId !== 'workload') throw new Error('Choose a workload from the palette.');
  const inputs = diagramEndpoints(model, view, 'input');
  const outputs = diagramEndpoints(model, view, 'output');
  const consumed = new Set(model.connections.map(link => link.to));
  const sent = new Set(model.connections.map(link => link.from));
  for (const { arm, side } of connectorMemberEndpoints(model, model)) {
    (side === 'inputs' ? consumed : sent).add(arm.endpoint);
  }
  const target = preferredBoundary(inputs, consumed, sent);
  const completion = preferredBoundary(outputs, sent, consumed);
  if (!target || !completion) throw new Error('Place a member with input and output ports first.');
  const id = unusedId('workload', model.workloads.map(item => item.id));
  model.workloads.push({ id, target, completion, schedule: 'once', startMs: 0, intervalMs: null, untilMs: null, deadlineMs: 1000 });
  return selectNode(`workload:${id}`);
}

function addLibrary(model, view, toolId) {
  // A new component type starts with the starter behavior, as New component gives it, so the design stays runnable.
  if (toolId === 'component') return selectNode(`type:${createComponentKind(model, 'processor').id}`);
  if (toolId.startsWith('component-kind:')) return selectNode(`type:${createComponentKind(model, toolId.split(':')[1]).id}`);
  if (toolId === 'connector-type') return addConnectorType(model);
  if (toolId === 'event-type') return selectNode(`event-type:${addEventType(model)}`);
  if (toolId !== 'assembly' && toolId !== 'connector') throw new Error('Choose a component type, assembly or connector.');
  const entries = model.assemblyLibrary ??= [];
  const id = unusedId(toolId === 'connector' ? 'Connector' : 'Assembly', entries.map(item => item.id));
  entries.push({ id, kind: toolId === 'connector' ? 'connector' : 'component', hostRoles: ['processor'], inputs: [], outputs: [], instances: [], connections: [] });
  return { ...selectNode(`assembly:${id}`), open: viewOfAssembly(id) };
}

function defaultOutcome(probability = 1) {
  return { probability, durationMs: 10, emit: [] };
}

function addBehaviorHandler(type, selection) {
  const picked = selection?.id.startsWith('input:') ? selection.id.split(':')[1] : null;
  const ports = [...type.inputs].sort((left, right) => Number(right.id === picked) - Number(left.id === picked));
  for (const port of ports) {
    const candidates = [undefined, ...(type.states ?? [])];
    const index = candidates.findIndex(state => !type.handlers.some(item => item.input === port.id && item.state === state
      && item.event === undefined && item.requestClass === undefined));
    if (index >= 0) {
      const next = { input: port.id, outcomes: [defaultOutcome()] };
      if (candidates[index] !== undefined) next.state = candidates[index];
      type.handlers.push(next);
      return selectNode(`handler:${type.handlers.length - 1}`);
    }
  }
  throw new Error('All current inputs and states already have handlers. Add a port or state, or set a request-class guard on a handler.');
}

function addBehaviorOutcome(type, selection) {
  const key = selection?.id.split(':') ?? [];
  const index = ['handler', 'outcome', 'trigger', 'alternative'].includes(key[0]) ? Number(key[1]) : 0;
  const handler = type.handlers[index];
  if (!handler) throw new Error('Add a handler before adding an outcome.');
  handler.outcomes.push(defaultOutcome(0));
  return selectNode(`outcome:${index}:${handler.outcomes.length - 1}`);
}

/** The outcome a new output joins: the selected outcome, or the only outcome of the selected handler. */
function selectedOutcome(type, selection) {
  const [kind, handlerIndex, outcomeIndex] = selection?.id.split(':') ?? [];
  const outcomes = ['handler', 'outcome'].includes(kind) ? type.handlers[handlerIndex]?.outcomes : undefined;
  if (kind === 'outcome') return outcomes?.[outcomeIndex];
  return outcomes?.length === 1 ? outcomes[0] : undefined;
}

/**
 * Add a port. Wired, a new input comes with its handler and a new output joins the selected outcome's
 * emissions; a gesture that draws the port's own relationship asks for the bare port instead.
 */
function addBehaviorPort(type, direction, selection, wired) {
  const id = unusedId(direction, [...type.inputs, ...type.outputs].map(port => port.id));
  (direction === 'input' ? type.inputs : type.outputs).push({ id, event: 'Event' });
  if (wired && direction === 'input') type.handlers.push({ input: id, outcomes: [defaultOutcome()] });
  if (wired && direction === 'output') selectedOutcome(type, selection)?.emit.push(id);
  return selectNode(`${direction}:${id}`);
}

function addBehaviorRoute(type, selection) {
  const output = selection?.id.startsWith('output:') ? selection.id.split(':')[1] : null;
  const candidates = type.outputs.filter(port => !type.routes?.some(route => route.output === port.id));
  const port = candidates.find(item => item.id === output) ?? candidates[0];
  if (!port) throw new Error('Every output already has a routing attachment. Add another output to attach a route.');
  (type.routes ??= []).push({ output: port.id, policy: 'round-robin', telemetry: { kind: 'live' } });
  return selectNode(`route:${port.id}`);
}

function addBehavior(model, view, toolId, selection, { wireBehavior = true } = {}) {
  const type = diagramType(model, view);
  const actions = {
    handler: () => addBehaviorHandler(type, selection),
    outcome: () => addBehaviorOutcome(type, selection),
    route: () => addBehaviorRoute(type, selection),
    state: () => {
      const states = type.states ??= [];
      const id = unusedId('state', states);
      states.push(id);
      type.initialState ??= id;
      return selectNode(`state:${id}`);
    },
  };
  if (toolId === 'input' || toolId === 'output') return addBehaviorPort(type, toolId, selection, wireBehavior);
  if (!Object.hasOwn(actions, toolId)) throw new Error('Choose a behavior element from the palette.');
  return actions[toolId]();
}

/** Add an optional element (`element:{slot}`) to the open connector type. */
function addConnector(model, view, toolId) {
  const [kind, slot] = toolId.split(':');
  if (kind !== 'element') throw new Error('Choose Join, Shared buffer, Receiver buffer or Reply.');
  addConnectorElement(model, view.typeId, slot);
  return selectNode(elementNodeId(slot));
}

const adders = {
  topology: addTopology, deployment: addDeployment, workload: addWorkload, library: addLibrary, behavior: addBehavior, connector: addConnector,
};

/**
 * Place a palette tool into the authored view, leaving the input document untouched. Pass wireBehavior
 * false for a behavior port whose relationship the caller draws itself.
 */
export function diagramAdd(model, view, toolId, selection, options = {}) {
  const next = structuredClone(model);
  return { model: next, ...adders[view.kind](next, view, toolId, selection, options) };
}

/**
 * Watch with a watchdog, as one edit (spec section 6). `choice` is a value of `watchdogChoices`: an existing watchdog of
 * the scope, or a new watchdog of a kind, which runs on the component's host. Without `componentId` the new watchdog
 * runs on the scope's first host and watches nothing yet. Selects the watchdog.
 */
export function diagramWatchWith(model, view, { componentId, choice }) {
  const next = structuredClone(model);
  const scope = diagramScope(next, view);
  const { watchdog, method } = parseWatchdogChoice(choice);
  let id = watchdog;
  if (method) {
    id = placeType(next, scope, createComponentKind(next, `${method}-watchdog`)).select.id.split(':')[1];
    const component = scope.instances.find(item => item.id === componentId);
    if (component) scope.instances.find(item => item.id === id).host = component.host;
  }
  if (componentId === undefined) {
    return { model: next, ...selectNode(`instance:${id}`), notice: `${id} added. Choose the components it watches under Watched components.` };
  }
  return { model: next, ...watchComponent(next, scope, id, componentId) };
}

export function diagramHandle(nodes, endpoint) {
  const item = nodes.find(node => node.id === endpoint.node);
  // A port drawn for display only, as on a type's card in the Components view, is no handle.
  const port = item?.ports.find(port => port.id === endpoint.port && !port.display);
  if (!port) throw new Error('Choose a visible diagram handle.');
  return { item, port, address: `${item.record.id}.${port.id}` };
}

function outputRoute(model, definition, port) {
  if (!definition.hostRoles) return definition.routes?.find(route => route.output === port);
  const endpoint = definition.outputs.find(item => item.id === port);
  const [member, boundPort] = endpoint.from.split('.');
  const bound = diagramMembers(definition).find(item => item.id === member);
  return outputRoute(model, memberDefinition(model, bound), boundPort);
}

/** The connector instance an output already feeds, with the output role that takes further receivers. */
function fedConnector(model, scope, address) {
  for (const instance of scope.connectorInstances ?? []) {
    const roles = connectorType(model, instance.type).roles;
    const arm = instance.attachments.find(item => item.endpoint === address
      && roles.find(role => role.id === item.role).direction === 'input');
    if (!arm) continue;
    const phase = roles.find(role => role.id === arm.role).phase;
    return { instance, role: roles.find(role => role.direction === 'output' && role.phase === phase) };
  }
  return null;
}

/** Refuse a line whose output sends a type the input does not accept, in the words of the design's order. */
function requireConformingEvents(order, from, to) {
  if (order.conforms(from.port.event, to.port.event)) return;
  const sending = `${from.address} carries ${from.port.event}. ${to.address} accepts ${to.port.event}.`;
  throw new Error(order.declared
    ? `${sending} The output's event type must be the input's type or one of its subtypes.`
    : `Event types must match. ${sending} Choose a port with a matching event type.`);
}

function topologyWrite(model, view, from, to, { connector = 'direct:queue' } = {}) {
  const scope = diagramScope(model, view);
  const watched = watchByConnection(model, scope, from, to);
  if (watched) return watched;
  if (from.item.kind === 'connector-instance' || to.item.kind === 'connector-instance') return attachConnector(model, scope, from, to);
  requireConformingEvents(eventTypeOrder(model), from, to);
  if (from.item.kind === 'input' && to.item.kind === 'output') {
    throw new Error('Bind each public port to an internal member port.');
  }
  if (from.item.kind === 'input') {
    scope.inputs.find(item => item.id === from.item.record.id).to = to.address;
    return selectEdge(`binding:${from.item.id}`);
  }
  if (to.item.kind === 'output') {
    scope.outputs.find(item => item.id === to.item.record.id).from = from.address;
    return selectEdge(`binding:${to.item.id}`);
  }
  // An output attaches to one connector: a new receiver joins the connector the output already feeds.
  const fed = fedConnector(model, scope, from.address);
  if (fed) return attachConnector(model, scope, { item: { kind: 'connector-instance', record: fed.instance }, port: fed.role }, to);
  requireFreeNamedOutput(model, scope, from.address);
  const id = unusedId('connection', connectorScopeIds(scope));
  const routed = outputRoute(model, memberDefinition(model, from.item.record), from.port.id);
  const { mode: chosen = 'queue' } = parseConnectorChoice(connector);
  const link = { id, from: from.address, to: to.address, mode: routed && chosen === 'queue' ? 'dispatch' : chosen, delayMs: 0 };
  scope.connections.push(link);
  const siblings = connectorSiblings(model, scope, link);
  if (scope.connections.some(item => item !== link && item.from === link.from && item.to === link.to)) {
    throw new Error('This output already connects to that input.');
  }
  if (siblings[0]?.mode === 'call') throw new Error('A blocking call can have only one destination.');
  if (siblings.length) {
    link.mode = siblings[0].mode;
    if (link.mode === 'dispatch') link.delayMs = siblings[0].delayMs;
  }
  return { ...selectEdge(`connection:${id}`), ...(!siblings.length && !connector.startsWith('direct:') && { typed: connector }) };
}

/**
 * A line drawn with a typed choice becomes a connector instance named after its type, as one placed from the
 * palette is ({type}1, {type}2, …).
 */
function drawTyped(model, view, line, choice) {
  const id = line.select.id.slice('connection:'.length);
  const converted = convertConnector(model, view, { kind: 'connection', record: { id } }, choice);
  const scope = diagramScope(converted.model, view);
  const instance = scope.connectorInstances.find(item => item.id === id);
  instance.id = unusedId(lowerInitial(instance.type), connectorScopeIds(scope).filter(taken => taken !== id));
  return { model: converted.model, ...selectNode(`connector-instance:${instance.id}`) };
}

function deploymentWrite(model, view, from, to) {
  if (isNetworkPort(from.port.id) || isNetworkPort(to.port.id)) return addNetworkLink(model, from, to);
  if (isSitePort(from.port.id) || isSitePort(to.port.id)) return addSiteLink(model, from, to);
  if (to.port.id !== 'allocation') throw new Error('Connect an instance or role to an allocation handle.');
  const scope = diagramScope(model, view);
  const host = to.item.record.id;
  if (from.item.kind === 'instance') {
    scope.instances.find(item => item.id === from.item.record.id).host = host;
  } else if (from.item.kind === 'replica') {
    moveReplica(model, from.item.record, host);
  } else if (from.item.kind === 'assembly') {
    const occurrence = scope.assemblies.find(item => item.id === from.item.record.id);
    const role = from.port.id.slice('role:'.length);
    occurrence.hosts[role] = host;
  } else throw new Error('Connect an instance or role to an allocation handle.');
  return selectEdge(`allocation:${from.item.id}:${from.port.id}`);
}

function workloadWrite(model, view, from, to) {
  if (from.item.kind === 'workload' && to.item.kind !== 'workload') {
    const stream = model.workloads.find(item => item.id === from.item.record.id);
    stream.target = to.address;
    return selectEdge(`workload-target:${stream.id}`);
  }
  if (from.item.kind !== 'workload' && to.item.kind === 'workload') {
    const stream = model.workloads.find(item => item.id === to.item.record.id);
    if (to.port.id === 'completion') {
      stream.completion = from.address;
      return selectEdge(`workload-completion:${stream.id}`);
    }
    const assertions = stream.assertions ??= [];
    assertions.push({ output: from.address, count: 1 });
    return selectEdge(`workload-assertion:${stream.id}:${assertions.length - 1}`);
  }
  throw new Error('Connect a workload’s Arrives at handle to a member input, or a member output to its Completes at or Also check handle.');
}

function behaviorOutcomes(type, handlerIndex, itemIndex) {
  return type.handlers[handlerIndex].outcomes[itemIndex];
}

function reattachOutcome(type, targetIndex, originIndex, outcomeIndex) {
  if (targetIndex === originIndex) return selectEdge(`alternative:${originIndex}:${outcomeIndex}`);
  const origin = type.handlers[originIndex].outcomes;
  if (origin.length < 2) throw new Error('A handler needs an outcome. Add another outcome before moving this one.');
  const [item] = origin.splice(outcomeIndex, 1);
  const destination = type.handlers[targetIndex].outcomes;
  normalizeOutcomeMass(origin);
  destination.push({ ...item, probability: 0 });
  return selectEdge(`alternative:${targetIndex}:${destination.length - 1}`);
}

function drawStateTransition(type, from, to) {
  const source = from.item.record.id;
  const target = to.item.record.id;
  const available = type.inputs.find(port => !type.handlers.some(handler => handler.input === port.id
    && handler.state === source && handler.event === undefined && handler.requestClass === undefined));
  if (!available) {
    throw new Error('Add an input with no default handler for this state, or edit the existing handlers in Activity.');
  }
  type.handlers.push({ input: available.id, state: source, outcomes: [{ ...defaultOutcome(), nextState: target }] });
  return selectEdge(stateTransitionId(type.handlers.length - 1, 0, source));
}

function behaviorWrite(model, view, from, to) {
  const type = diagramType(model, view);
  if (view.notation === 'state') return drawStateTransition(type, from, to);
  const [, fromIndex, fromOutcome] = from.item.id.split(':');
  const [, toIndex, toOutcome] = to.item.id.split(':');
  const pair = `${from.port.id}:${to.port.id}`;
  if (pair === 'trigger:trigger') {
    const entry = type.handlers[toIndex];
    const input = from.item.record.id;
    const duplicate = type.handlers.some(item => item !== entry && item.input === input
      && item.state === entry.state && item.event === entry.event && item.requestClass === entry.requestClass);
    if (duplicate) throw new Error('This input already has a handler with the same guards.');
    entry.input = input;
    return selectEdge(`trigger:${toIndex}`);
  }
  if (pair === 'alternative:alternative') return reattachOutcome(type, fromIndex, toIndex, toOutcome);
  if (from.item.kind !== 'outcome') throw new Error('Choose a compatible behavior handle.');
  const outcome = behaviorOutcomes(type, fromIndex, fromOutcome);
  const key = `${fromIndex}:${fromOutcome}`;
  if (pair === 'emit:emit') {
    if (outcome.emit.includes(to.item.record.id)) throw new Error('This outcome already emits that output.');
    outcome.emit.push(to.item.record.id);
    return selectEdge(`emission:${key}:${outcome.emit.length - 1}`);
  }
  if (pair === 'timer:timer') {
    const timers = outcome.timers ??= [];
    timers.push({ input: to.item.record.id, delayMs: 1 });
    return selectEdge(`timer:${key}:${timers.length - 1}`);
  }
  if (pair === 'state:state') {
    outcome.nextState = to.item.record.id;
    return selectEdge(`state-change:${key}`);
  }
  throw new Error('Choose a compatible behavior handle.');
}

/** A line from a type's Is a handle to another type's Subtypes handle makes the second a parent of the first. */
function libraryWrite(model, view, from, to) {
  if (from.item.kind !== 'event-type' || to.item.kind !== 'event-type') throw new Error('Connect an event type’s Is a handle to another event type.');
  const child = from.item.record.id;
  const parent = to.item.record.id;
  if (child === parent) throw new Error(`${child} cannot be its own parent.`);
  const { parents } = from.item.record;
  if (parents.includes(parent)) throw new Error(`${child} is already ${withArticle(parent)}.`);
  if (eventTypeOrder(model).isA(parent, child)) {
    throw new Error(`${parent} is already ${withArticle(child)}, so ${child} cannot also be ${withArticle(parent)}.`);
  }
  setEventTypeParents(model, child, [...parents, parent]);
  return selectEdge(`generalization:${child}:${parent}`);
}

const writers = { library: libraryWrite, topology: topologyWrite, deployment: deploymentWrite, workload: workloadWrite, behavior: behaviorWrite };

/**
 * Connect two visible handles. A direction or compatibility failure leaves the document untouched. In Architecture,
 * `connector` is the New connectors choice (`direct:queue` by default) that a line between two free ports is drawn with.
 */
export function diagramConnect(model, view, from, to, options = {}) {
  const next = structuredClone(model);
  const { nodes } = diagramSnapshot(next, view);
  const source = diagramHandle(nodes, from);
  const target = diagramHandle(nodes, to);
  if (source.port.direction !== 'output' || target.port.direction !== 'input') throw new Error('Connect an output to an input.');
  const write = writers[view.kind];
  if (!write) throw new Error('Connections are unavailable in this view.');
  const { typed, ...written } = write(next, view, source, target, options);
  return typed ? drawTyped(next, view, written, typed) : { model: next, ...written };
}

/** Explain whether handles can connect without changing the supplied design. */
export function diagramConnectionIssue(model, view, from, to, options) {
  try {
    diagramConnect(model, view, from, to, options);
    return null;
  } catch (error) {
    return error.message;
  }
}
