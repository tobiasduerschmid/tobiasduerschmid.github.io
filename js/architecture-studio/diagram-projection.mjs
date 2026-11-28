import {
  connectorAttachmentEdge, connectorAttachmentRole, connectorInstanceNode, connectorType,
} from './diagram-connectors.mjs';
import { namedConnectorProtocols } from './analysis.mjs';
import { networkIn, networkLinkId, networkOut, networkSettingsId } from './diagram-network.mjs';

const handle = (node, port) => ({ node, port });
const port = (id, label, direction, event) => ({ id, label, direction, event });
const input = (id, label, event) => port(id, label, 'input', event);
const output = (id, label, event) => port(id, label, 'output', event);
const tool = (id, label, disabled) => ({ id, label, ...(disabled && { disabled }) });
const memberKind = record => ('definition' in record ? 'assembly' : 'instance');
const memberId = record => `${memberKind(record)}:${record.id}`;
const typeView = typeId => ({ kind: 'behavior', typeId });
const assemblyView = assembly => ({ kind: 'topology', assembly });
const definitionLabel = definition => definition.label?.trim() || definition.id;

function node(kind, record, options = {}) {
  return { id: `${kind}:${record.id}`, kind, record, label: record.id, ports: [], ...options };
}

function edge(kind, id, from, to, label, record) {
  return { id: `${kind}:${id}`, kind, from, to, label, record };
}

export function diagramScope(model, view) {
  if (view.assembly === undefined) return model;
  const scope = model.assemblyLibrary?.find(item => item.id === view.assembly);
  if (!scope) throw new Error(`Assembly definition ${view.assembly} is no longer available.`);
  return scope;
}

export function diagramType(model, view) {
  const type = model.types.find(item => item.id === view.typeId);
  if (!type) throw new Error(`Component type ${view.typeId} is no longer available.`);
  return type;
}

export function diagramMembers(scope) {
  return [...scope.instances, ...(scope.assemblies ?? [])];
}

export function memberDefinition(model, record) {
  return 'definition' in record
    ? model.assemblyLibrary.find(item => item.id === record.definition)
    : model.types.find(item => item.id === record.type);
}

export function diagramAddresses(scope, nodes) {
  const members = new Map(diagramMembers(scope).map(item => [item.id, memberId(item)]));
  function endpoint(address) {
    const [member, portId] = address.split('.');
    return handle(members.get(member), portId);
  }
  function addresses(direction) {
    return nodes.filter(item => item.kind === 'instance' || item.kind === 'assembly')
      .flatMap(item => item.ports.filter(candidate => candidate.direction === direction)
        .map(candidate => ({ address: `${item.record.id}.${candidate.id}`, event: candidate.event })));
  }
  return { endpoint, addresses };
}

function memberNode(model, record) {
  const definition = memberDefinition(model, record);
  return node(memberKind(record), record, {
    notation: 'component',
    detail: definitionLabel(definition),
    ports: [...definition.inputs.map(item => input(item.id, item.id, item.event)),
      ...definition.outputs.map(item => output(item.id, item.id, item.event))],
    open: 'definition' in record ? assemblyView(record.definition) : typeView(record.type),
  });
}

const protocol = { queue: 'Queued', call: 'Blocking call', dispatch: 'Dispatch' };

function setTopologyColumns(nodes, edges) {
  const byId = new Map(nodes.map(item => [item.id, item]));
  const incoming = new Map(nodes.map(item => [item.id, 0]));
  const outgoing = new Map(nodes.map(item => [item.id, []]));
  for (const { from, to, layout } of edges) {
    if (from.node === to.node || layout === 'feedback') continue;
    incoming.set(to.node, incoming.get(to.node) + 1);
    outgoing.get(from.node).push(to.node);
  }
  const frontier = nodes.filter(item => incoming.get(item.id) === 0);
  for (const item of frontier) {
    for (const targetId of outgoing.get(item.id)) {
      const target = byId.get(targetId);
      target.column = Math.max(target.column ?? 0, Math.min((item.column ?? 0) + 1, 5));
      incoming.set(targetId, incoming.get(targetId) - 1);
      if (!incoming.get(targetId)) frontier.push(target);
    }
  }
  // Keep isolated nodes next to peers of their type when the topology already has them.
  for (const item of nodes) {
    if (item.column !== undefined || edges.some(link => link.to.node === item.id || link.from.node === item.id)) continue;
    const peer = nodes.find(other => other.column !== undefined && other.kind === item.kind && other.detail === item.detail);
    if (peer) item.column = peer.column;
  }
}

function assemblyTools(model, scope) {
  return (model.assemblyLibrary ?? []).filter(item => item !== scope)
    .map(item => tool(`assembly:${item.id}`, definitionLabel(item)));
}

function boundaryNode(record, direction) {
  const handlePort = direction === 'input' ? output : input;
  return node(direction, record, { notation: 'boundary-port', detail: `Public ${direction} · ${record.event}`, ports: [handlePort(record.id, record.id, record.event)] });
}

function namedConnectorNode(model, record, nested) {
  const type = connectorType(model, record.type);
  return node('connector-instance', record, {
    notation: 'named-connector', role: nested, detail: type.id,
    protocol: namedConnectorProtocols[type.kind].label,
    ports: type.roles.map(role => ({ ...port(role.id, role.id, role.direction, role.event), phase: role.phase })),
  });
}

function namedConnectorArms(model, scope, endpoint) {
  return (scope.connectorInstances ?? []).flatMap(instance => instance.attachments.map((arm, index) => {
    const role = connectorAttachmentRole(model, instance, arm);
    const connector = handle(connectorInstanceNode(instance.id), role.id);
    const member = endpoint(arm.endpoint);
    const [from, to] = role.direction === 'input' ? [member, connector] : [connector, member];
    const label = arm.match === undefined ? 'Attachment' : `Match ${arm.match}`;
    return {
      id: connectorAttachmentEdge(instance.id, index), kind: 'connector-attachment', from, to, label, record: arm,
      connectorId: instance.id, attachmentIndex: index, notation: 'connector-arm', caption: arm.match !== undefined,
      rewire: [role.direction === 'input' ? 'from' : 'to'], ...(role.phase === 'reply' && { layout: 'feedback' }),
    };
  }));
}

function topology(model, view) {
  const scope = diagramScope(model, view);
  const placements = [
    ...diagramMembers(scope).map(item => ({ ...memberNode(model, item), role: Boolean(view.assembly) })),
    ...(scope.connectorInstances ?? []).map(item => namedConnectorNode(model, item, Boolean(view.assembly))),
  ];
  const { endpoint, addresses } = diagramAddresses(scope, placements);
  const inputs = (scope.inputs ?? []).map(item => boundaryNode(item, 'input'));
  const outputs = (scope.outputs ?? []).map(item => boundaryNode(item, 'output'));
  const nodes = [...inputs, ...placements, ...outputs];
  const edges = scope.connections.map(item => ({
    ...edge('connection', item.id, endpoint(item.from), endpoint(item.to), protocol[item.mode], item), notation: 'assembly', rewire: ['from', 'to'],
  }));
  for (const item of inputs) edges.push({ ...edge('binding', item.id, handle(item.id, item.record.id), endpoint(item.record.to), 'Input binding', item.record),
    notation: 'delegation', caption: false, rewire: ['to'] });
  for (const item of outputs) edges.push({ ...edge('binding', item.id, endpoint(item.record.from), handle(item.id, item.record.id), 'Output binding', item.record),
    notation: 'delegation', caption: false, rewire: ['from'] });
  edges.push(...namedConnectorArms(model, scope, endpoint));
  setTopologyColumns(nodes, edges);
  if (view.assembly) {
    for (const item of inputs) item.column = 0;
    for (const item of placements) item.column = Math.max(1, item.column ?? 1);
    const last = Math.max(1, ...placements.map(item => item.column)) + 1;
    for (const item of outputs) item.column = last;
  }
  const palette = [tool('component', 'New component'), ...model.types.map(item => tool(`type:${item.id}`, item.id)), ...assemblyTools(model, scope),
    ...(model.connectorTypes ?? []).map(item => tool(`connector-type:${item.id}`, item.id))];
  if (view.assembly) {
    if (addresses('input').length) palette.push(tool('input', 'Public input'));
    if (addresses('output').length) palette.push(tool('output', 'Public output'));
  }
  return { key: view.assembly ? `topology:${view.assembly}` : 'topology', title: view.assembly ? definitionLabel(scope) : 'Architecture',
    notation: 'component', internalStructure: Boolean(view.assembly), nodes, edges, palette };
}

function deploymentMember(model, hostKind) {
  return record => {
    const base = memberNode(model, record);
    const containers = 'definition' in record ? Object.entries(record.hosts)
      .map(([role, host]) => ({ host: `${hostKind}:${host}`, role })) : [{ host: `${hostKind}:${record.host}` }];
    return { ...base, containers, role: hostKind === 'host-role', column: 0, ports: 'definition' in record
      ? memberDefinition(model, record).hostRoles.map(role => output(`role:${role}`, role))
      : [{ ...output('host', 'Runs on'), editOnly: true }], record, open: base.open };
  };
}

function networkConnections(model) {
  return (model.networkLinks ?? []).map(record => ({
    id: networkLinkId(record.id), kind: 'network-link', record, notation: 'physical-link',
    label: `${record.latencyMs} ms · ${record.bandwidthMbps} Mbps`,
    detail: record.bidirectional ? 'Both directions, with an independent lane in each direction.' : 'One direction, from source to destination.',
    from: handle(`host:${record.from}`, networkOut), to: handle(`host:${record.to}`, networkIn),
    bidirectional: record.bidirectional, rewire: ['from', 'to'],
  }));
}

function deployment(model, view) {
  const scope = diagramScope(model, view);
  const hostKind = view.assembly ? 'host-role' : 'host';
  const hosts = view.assembly ? scope.hostRoles.map(id => ({ id })) : model.hosts;
  const members = diagramMembers(scope).map(deploymentMember(model, hostKind));
  const resources = hosts.map(record => node(hostKind, record, {
    notation: view.assembly ? 'host-role' : 'device',
    detail: view.assembly ? 'Host role' : `${record.slots} processing ${record.slots === 1 ? 'lane' : 'lanes'}`,
    column: 1, ports: view.assembly ? [input('allocation', 'Allocation')]
      : [input(networkIn, 'Network'), output(networkOut, 'Network'), input('allocation', 'Allocation')],
  }));
  const allocation = (member, name, host, role) => ({
    ...edge('allocation', `${member.id}:${name}`, handle(member.id, name),
      handle(`${hostKind}:${host}`, 'allocation'), role ? `Host role ${role}` : 'Runs on', { host, role }),
    presentation: 'containment',
  });
  const edges = members.flatMap(member => member.kind === 'instance'
    ? [allocation(member, 'host', member.record.host)]
    : Object.entries(member.record.hosts).map(([role, host]) => allocation(member, `role:${role}`, host, role)));
  const physical = view.assembly ? [] : [node('network-settings', { id: 'configuration' }, {
    id: networkSettingsId, label: 'Network settings', presentation: 'settings',
  })];
  if (!view.assembly) edges.push(...networkConnections(model));
  return {
    key: view.assembly ? `deployment:${view.assembly}` : 'deployment',
    title: view.assembly ? `Deployment roles for ${definitionLabel(scope)}` : 'Deployment',
    notation: 'deployment', nodes: [...members, ...resources, ...physical], edges,
    ...(physical.length && { settings: networkSettingsId, settingsLabel: 'Network settings' }),
    palette: view.assembly ? [tool('host-role', 'Host role')] : [tool('host', 'Host')],
  };
}

function workload(model) {
  const members = diagramMembers(model).map(item => ({ ...memberNode(model, item), column: 1 }));
  const { endpoint, addresses } = diagramAddresses(model, members);
  const streams = model.workloads.map(record => node('workload', record, {
    notation: 'action',
    detail: `${{ once: 'One arrival', periodic: 'Periodic arrivals', poisson: 'Poisson arrivals' }[record.schedule]} · ${record.deadlineMs} ms deadline`,
    column: 0, ports: [output('target', 'Inject at input'), input('completion', 'Observe completion'), input('assertion', 'Check output')],
  }));
  const edges = streams.flatMap(item => {
    const { record } = item;
    return [flow(edge('workload-target', record.id, handle(item.id, 'target'), endpoint(record.target), 'Inject', record)),
      observation(edge('workload-completion', record.id, endpoint(record.completion), handle(item.id, 'completion'), 'Observe completion', record)),
      ...(record.assertions ?? []).map((assertion, index) => observation(edge('workload-assertion', `${record.id}:${index}`,
        endpoint(assertion.output), handle(item.id, 'assertion'), `Check ${assertion.count} ${assertion.count === 1 ? 'event' : 'events'}`, assertion)))];
  });
  const settings = node('experiment', model.experiment, { id: 'experiment:settings', label: 'Experiment', detail: `${model.experiment.horizonMs} ms horizon`, notation: 'note', column: 0 });
  const canPlace = addresses('input').length > 0 && addresses('output').length > 0;
  return { key: 'workload', title: 'Workload', notation: 'activity', nodes: [...streams, settings, ...members], edges,
    palette: [tool('workload', 'Arrival stream', !canPlace)],
    description: canPlace ? undefined : 'Add a component with input and output ports before placing an arrival stream.' };
}

function library(model) {
  const types = model.types.map(record => node('type', record, { notation: 'component', detail: 'Component type', open: typeView(record.id) }));
  const assemblies = (model.assemblyLibrary ?? []).map(record => node('assembly', record, {
    notation: 'component', label: definitionLabel(record), detail: record.kind === 'connector' ? 'Reusable connector' : 'Reusable assembly', open: assemblyView(record.id),
  }));
  const connectors = (model.connectorTypes ?? []).map(record => node('connector-type', record, {
    notation: 'named-connector', detail: namedConnectorProtocols[record.kind].label,
  }));
  return { key: 'library', title: 'Library', nodes: [...types, ...assemblies, ...connectors], edges: [],
    palette: [tool('component', 'Component type'), tool('assembly', 'Assembly'), tool('connector-type', 'Connector type'), tool('connector', 'Connector assembly')] };
}

const flow = item => ({ ...item, notation: 'flow' });
const observation = item => ({ ...flow(item), presentation: 'observation', detail: 'Measures an output. It does not generate an arrival.' });

function behaviorPort(record, direction, receivesTimer = false) {
  return direction === 'input'
    ? node('input', record, { notation: 'event', eventDirection: 'receive', detail: record.event, column: 0,
      ports: [output('trigger', 'Start handler'), { ...input('timer', 'Receive timer'), editOnly: !receivesTimer }] })
    : node('output', record, { notation: 'event', eventDirection: 'send', detail: record.event, column: 3, ports: [input('emit', 'Emit event')] });
}

function authoredGuard(handler) {
  return [handler.state && `state = ${handler.state}`, handler.requestClass && `request class = ${handler.requestClass}`].filter(Boolean).join(', ');
}

function handlerDiagram(handler, handlerIndex) {
  const id = `handler:${handlerIndex}`;
  const guard = authoredGuard(handler);
  const entry = node('handler', handler, { id, label: `Handle ${handler.input}`, notation: 'action',
    column: 1, ports: [input('trigger', 'Input event'), output('alternative', 'Outcomes')] });
  const nodes = [entry];
  const edges = [flow({ ...edge('trigger', handlerIndex, handle(`input:${handler.input}`, 'trigger'), handle(id, 'trigger'),
    guard ? `[${guard}]` : 'Starts handler', handler), caption: Boolean(guard) })];
  for (const [index, outcome] of handler.outcomes.entries()) {
    const key = `${handlerIndex}:${index}`;
    const id = `outcome:${key}`;
    nodes.push(node('outcome', outcome, {
      id, label: `Outcome ${index + 1}`, notation: 'action', detail: `${outcome.durationMs} ms · ${Number((outcome.probability * 100).toPrecision(5))}%`,
      column: 2, ports: [input('alternative', 'Handler outcome'),
        { ...output('emit', 'Emit event'), editOnly: !outcome.emit.length },
        { ...output('timer', 'Schedule timer'), editOnly: !outcome.timers?.length },
        { ...output('state', 'Set state'), editOnly: !outcome.nextState }],
    }));
    edges.push(flow({ ...edge('alternative', key, handle(entry.id, 'alternative'), handle(id, 'alternative'), 'Outcome', outcome), caption: false }));
    for (const [position, outputId] of outcome.emit.entries()) {
      edges.push(flow({ ...edge('emission', `${key}:${position}`, handle(id, 'emit'), handle(`output:${outputId}`, 'emit'), 'Emits', { output: outputId }),
        caption: false }));
    }
    for (const [position, timer] of (outcome.timers ?? []).entries()) {
      edges.push(flow(edge('timer', `${key}:${position}`, handle(id, 'timer'), handle(`input:${timer.input}`, 'timer'), `Timer · ${timer.delayMs} ms`, timer)));
    }
    if (outcome.nextState) edges.push(flow(edge('state-change', key, handle(id, 'state'), handle(`state:${outcome.nextState}`, 'state'), 'Sets state', { nextState: outcome.nextState })));
  }
  return { nodes, edges };
}

function behavior(model, view) {
  const type = diagramType(model, view);
  if (view.notation === 'state') return stateMachine(type);
  const steps = type.handlers.map(handlerDiagram);
  const receivesTimer = new Set(type.handlers.flatMap(handler => handler.outcomes.flatMap(
    outcome => (outcome.timers ?? []).map(timer => timer.input))));
  const outputs = type.outputs.map(record => behaviorPort(record, 'output'));
  const routes = (type.routes ?? []).map(record => node('route', record, {
    id: `route:${record.output}`, label: `Route ${record.output}`, detail: typeof record.policy === 'string' ? record.policy : 'Custom policy',
    notation: 'action', column: 4,
  }));
  const nodes = [
    ...type.inputs.map(record => behaviorPort(record, 'input', receivesTimer.has(record.id))),
    ...steps.flatMap(step => step.nodes), ...outputs,
    ...(type.states ?? []).map(id => node('state', { id, initial: id === type.initialState }, {
      notation: 'state', detail: id === type.initialState ? 'Initial state' : 'Local state', column: 3, ports: [input('state', 'Set state')],
    })),
    ...routes,
  ];
  const settings = node('type', type, { notation: 'component', detail: 'Component type', presentation: nodes.length ? 'settings' : undefined });
  nodes.unshift(settings);
  const alternate = type.states?.length ? { label: 'State machine', view: { ...typeView(type.id), notation: 'state' } } : undefined;
  return { key: `behavior:${type.id}`, title: `${type.id} behavior`, notation: 'activity', alternate, settings: settings.presentation ? settings.id : undefined,
    nodes, edges: steps.flatMap(step => step.edges),
    palette: [tool('input', 'Input port'), tool('output', 'Output port'), tool('handler', 'Handler', !type.inputs.length),
      tool('outcome', 'Outcome', !type.handlers.length), tool('state', 'Local state'), tool('route', 'Routing attachment', !type.outputs.length)] };
}

// The engine matches states before class-only rules, then picks the most specific matching class.
function guardPriority(handler) {
  return 2 * Number(handler.state !== undefined) + Number(handler.requestClass !== undefined);
}

function stateGuard(type, handler, state) {
  if (handler.state !== undefined && handler.state !== state) return null;
  const higher = type.handlers.filter(candidate => candidate.input === handler.input
    && (candidate.state === undefined || candidate.state === state) && guardPriority(candidate) > guardPriority(handler));
  if (higher.some(candidate => candidate.requestClass === undefined)) return null;
  if (handler.requestClass !== undefined) {
    return higher.some(candidate => candidate.requestClass === handler.requestClass) ? null : `request class = ${handler.requestClass}`;
  }
  const excluded = [...new Set(higher.map(candidate => candidate.requestClass))];
  return excluded.length ? `request class not in {${excluded.join(', ')}}` : '';
}

function transitionLabel(eventPort, guard, outcome) {
  const event = `${eventPort.id}(${eventPort.event})`;
  const condition = guard ? ` [${guard}]` : '';
  const effects = [`service ${outcome.durationMs} ms`, ...(outcome.timers ?? []).map(timer => `schedule ${timer.input} after ${timer.delayMs} ms`),
    ...outcome.emit.map(id => `emit ${id}`)];
  const chance = outcome.probability === 1 ? '' : ` {p = ${outcome.probability}${outcome.probability === 0 ? ', disabled' : ''}}`;
  return `${event}${condition} / ${effects.join(', ')}${chance}`;
}

export const stateTransitionId = (handler, outcome, from) => `outcome:${handler}:${outcome}:${from}`;

function projectedTransitions(type, state) {
  return type.handlers.flatMap((handler, handlerIndex) => {
    const condition = stateGuard(type, handler, state);
    if (condition === null) return [];
    const event = type.inputs.find(port => port.id === handler.input);
    return handler.outcomes.map((outcome, index) => {
      const internal = outcome.nextState === undefined;
      const source = handle(`state:${state}`, 'transition-out');
      const target = handle(`state:${outcome.nextState ?? state}`, 'transition-in');
      return {
        ...edge('outcome', `${handlerIndex}:${index}:${state}`, source, target, transitionLabel(event, condition, outcome), outcome),
        notation: 'transition', internal,
        ...(internal && { presentation: 'internal' }),
        detail: `Conditional on the selected handler. ${internal ? 'Keeps the current state.' : 'Sets the destination state after service.'}`,
      };
    });
  });
}

function stateMachine(type) {
  const states = (type.states ?? []).map(id => node('state', { id, initial: id === type.initialState }, {
    notation: 'state',
    ports: [input('transition-in', 'Transition to'), output('transition-out', 'Transition from')],
  }));
  const edges = states.flatMap(item => projectedTransitions(type, item.record.id));
  if (type.initialState) {
    states.unshift(node('initial', { id: 'entry' }, { label: 'Initial pseudostate', notation: 'initial', readOnly: true }));
    edges.unshift({
      ...edge('initial-transition', type.initialState, handle('initial:entry'), handle(`state:${type.initialState}`), '', { state: type.initialState }),
      notation: 'transition', readOnly: true, detail: `Initial pseudostate enters ${type.initialState}.`,
    });
  }
  return {
    key: `behavior:${type.id}:state`, title: `${type.id} state machine`, notation: 'state', nodes: states, edges, palette: [tool('state', 'Local state')],
    alternate: { label: 'Activity', view: typeView(type.id) },
  };
}

const views = { topology, deployment, workload, library, behavior };

/** Project authored records into the selected diagram without changing the design. */
export function diagramSnapshot(model, view) {
  const project = views[view.kind];
  if (!project) throw new Error('Choose a diagram view.');
  return project(model, view);
}
