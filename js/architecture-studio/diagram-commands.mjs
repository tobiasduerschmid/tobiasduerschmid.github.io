import {
  diagramAddresses, diagramMembers, diagramScope, diagramSnapshot, diagramType, memberDefinition, stateTransitionId,
} from './diagram-projection.mjs';
import { addHost, normalizeOutcomeMass, unusedId } from './diagram-edit-utils.mjs';
import { addHostRole, connectorSiblings, defaultHost } from './diagram-references.mjs';
import { addConnectorType, attachConnector, connectorMemberEndpoints, connectorScopeIds, placeConnector, requireFreeNamedOutput } from './diagram-connectors.mjs';
import { addNetworkLink, isNetworkPort } from './diagram-network.mjs';

const selectNode = id => ({ select: { kind: 'node', id } });
const selectEdge = id => ({ select: { kind: 'edge', id } });
const viewOfAssembly = assembly => ({ kind: 'topology', assembly });
const viewOfType = typeId => ({ kind: 'behavior', typeId });

function createType(model, working = false) {
  const id = unusedId('Component', model.types.map(type => type.id));
  const type = working ? {
    id, inputs: [{ id: 'receive', event: 'Event' }], outputs: [{ id: 'send', event: 'Event' }],
    handlers: [{ input: 'receive', outcomes: [{ probability: 1, durationMs: 10, emit: ['send'] }] }],
  } : { id, inputs: [], outputs: [], handlers: [] };
  model.types.push(type);
  return type;
}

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

/** Return the available typed member addresses in an authored scope. */
export function diagramEndpoints(model, view, direction) {
  const scope = diagramScope(model, view);
  const { nodes } = diagramSnapshot(model, { kind: 'topology', assembly: view.assembly });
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

function addTopology(model, view, toolId) {
  const scope = diagramScope(model, view);
  const [kind, definition] = toolId.split(':');
  if (kind === 'component') return placeType(model, scope, createType(model, true));
  if (kind === 'type') return placeType(model, scope, model.types.find(item => item.id === definition));
  if (kind === 'assembly') return placeAssembly(model, scope, model.assemblyLibrary?.find(item => item.id === definition));
  if (kind === 'connector-type') return placeConnector(model, scope, definition);
  if (view.assembly && (kind === 'input' || kind === 'output')) return addBoundary(model, view, kind);
  throw new Error('Choose a component, assembly, connector or public port from the palette.');
}

function addDeployment(model, view, toolId) {
  if (view.assembly && toolId === 'host-role') {
    const scope = diagramScope(model, view);
    return selectNode(`host-role:${addHostRole(model, scope)}`);
  }
  if (!view.assembly && toolId === 'host') return selectNode(`host:${addHost(model)}`);
  throw new Error('Choose a resource from the palette.');
}

function preferredBoundary(endpoints, occupied, linked) {
  const members = new Set([...linked].map(address => address.split('.')[0]));
  const open = endpoints.filter(({ value }) => !occupied.has(value));
  return (open.find(({ value }) => members.has(value.split('.')[0])) ?? open[0] ?? endpoints[0])?.value;
}

function addWorkload(model, view, toolId) {
  if (toolId !== 'workload') throw new Error('Choose an arrival stream from the palette.');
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
  if (toolId === 'component') {
    const { id } = createType(model);
    return { ...selectNode(`type:${id}`), open: viewOfType(id) };
  }
  if (toolId === 'connector-type') return addConnectorType(model);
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
    const index = candidates.findIndex(state => !type.handlers.some(item => item.input === port.id && item.state === state && item.requestClass === undefined));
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

function addBehaviorRoute(type, selection) {
  const output = selection?.id.startsWith('output:') ? selection.id.split(':')[1] : null;
  const candidates = type.outputs.filter(port => !type.routes?.some(route => route.output === port.id));
  const port = candidates.find(item => item.id === output) ?? candidates[0];
  if (!port) throw new Error('Every output already has a routing attachment. Add another output to attach a route.');
  (type.routes ??= []).push({ output: port.id, policy: 'round-robin', telemetry: { kind: 'live' } });
  return selectNode(`route:${port.id}`);
}

function addBehavior(model, view, toolId, selection) {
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
  if (toolId === 'input' || toolId === 'output') {
    const id = unusedId(toolId, [...type.inputs, ...type.outputs].map(port => port.id));
    const ports = toolId === 'input' ? type.inputs : type.outputs;
    ports.push({ id, event: 'Event' });
    return selectNode(`${toolId}:${id}`);
  }
  if (!Object.hasOwn(actions, toolId)) throw new Error('Choose a behavior element from the palette.');
  return actions[toolId]();
}

const adders = { topology: addTopology, deployment: addDeployment, workload: addWorkload, library: addLibrary, behavior: addBehavior };

/** Place a palette tool into the authored view, leaving the input document untouched. */
export function diagramAdd(model, view, toolId, selection) {
  const next = structuredClone(model);
  return { model: next, ...adders[view.kind](next, view, toolId, selection) };
}

export function diagramHandle(nodes, endpoint) {
  const item = nodes.find(node => node.id === endpoint.node);
  const port = item?.ports.find(port => port.id === endpoint.port);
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

function topologyWrite(model, view, from, to) {
  const scope = diagramScope(model, view);
  if (from.item.kind === 'connector-instance' || to.item.kind === 'connector-instance') return attachConnector(model, scope, from, to);
  if (from.port.event !== to.port.event) throw new Error(`Event types must match. ${from.address} carries ${from.port.event}. ${to.address} accepts ${to.port.event}. Choose a port with a matching event type.`);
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
  requireFreeNamedOutput(model, scope, from.address);
  const id = unusedId('connection', connectorScopeIds(scope));
  const routed = outputRoute(model, memberDefinition(model, from.item.record), from.port.id);
  const link = { id, from: from.address, to: to.address, mode: routed ? 'dispatch' : 'queue', delayMs: 0 };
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
  return selectEdge(`connection:${id}`);
}

function deploymentWrite(model, view, from, to) {
  if (isNetworkPort(from.port.id) || isNetworkPort(to.port.id)) return addNetworkLink(model, from, to);
  if (to.port.id !== 'allocation') throw new Error('Connect an instance or role to an allocation handle.');
  const scope = diagramScope(model, view);
  const host = to.item.record.id;
  if (from.item.kind === 'instance') {
    scope.instances.find(item => item.id === from.item.record.id).host = host;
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
  throw new Error('Connect an arrival stream to a member input, or a member output to an observation handle.');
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
    && handler.state === source && handler.requestClass === undefined));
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
      && item.state === entry.state && item.requestClass === entry.requestClass);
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

const writers = { topology: topologyWrite, deployment: deploymentWrite, workload: workloadWrite, behavior: behaviorWrite };

/** Connect two visible handles. A direction or compatibility failure leaves the document untouched. */
export function diagramConnect(model, view, from, to) {
  const next = structuredClone(model);
  const { nodes } = diagramSnapshot(next, view);
  const source = diagramHandle(nodes, from);
  const target = diagramHandle(nodes, to);
  if (source.port.direction !== 'output' || target.port.direction !== 'input') throw new Error('Connect an output to an input.');
  const write = writers[view.kind];
  if (!write) throw new Error('Connections are unavailable in this view.');
  return { model: next, ...write(next, view, source, target) };
}

/** Explain whether handles can connect without changing the supplied design. */
export function diagramConnectionIssue(model, view, from, to) {
  try {
    diagramConnect(model, view, from, to);
    return null;
  } catch (error) {
    return error.message;
  }
}
