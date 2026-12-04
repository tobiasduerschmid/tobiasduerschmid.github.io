// Connecting a watchdog to the components it watches (spec section 3). A watchdog owns one monitoring connector in
// its scope; watching a component adds that component's attachments to it, creating on the way the connector, its
// Library type, the ports the component's type lacks, and the monitoring events' sizes. Each edit mutates a draft, as
// the functions of diagram-connectors.mjs do, and the caller commits it as one undoable step.
import { isMonitoringKind, namedConnectorProtocols, validateArchitecture } from './analysis.mjs';
import { monitoringEvents } from './model.mjs';
import { uniqueTypeId } from './connector-catalog.mjs';
import { connectorScopeIds, connectorType } from './diagram-connectors.mjs';
import { unusedId } from './diagram-edit-utils.mjs';

/** The size class the monitoring events get: the smallest, 128 bytes. */
const monitoringEventBytes = 128;
const refusals = Object.freeze({
  assembly: 'Open the assembly and watch its parts. A watchdog watches components, not assemblies.',
  member: 'A watchdog watches components. Drop on a component, or choose one under Watched components.',
  itself: 'A watchdog cannot watch itself.',
});

const memberOf = endpoint => endpoint.split('.')[0];
const phaseOf = role => role.phase ?? 'request';
const typeOfInstance = (model, instance) => model.types.find(type => type.id === instance?.type);
const instanceIn = (scope, id) => scope.instances.find(item => item.id === id);

/** The watchdog's side of a monitoring connector, as watch.ts states it: it sends pings and takes echoes or heartbeats. */
function onWatchdogSide(kind, role) {
  if (kind === 'heartbeat') return role.direction === 'output';
  return (phaseOf(role) === 'request') === (role.direction === 'input');
}

/** The monitoring connectors of a scope, each with its kind and its attachments split into the two sides. */
function monitoringConnectors(model, scope) {
  return (scope.connectorInstances ?? []).flatMap(instance => {
    const type = connectorType(model, instance.type);
    if (!type || !isMonitoringKind(type.kind)) return [];
    const side = arm => onWatchdogSide(type.kind, type.roles.find(role => role.id === arm.role));
    return [{
      instance, type,
      watchdog: instance.attachments.filter(side).map(arm => memberOf(arm.endpoint))[0],
      watched: [...new Set(instance.attachments.filter(arm => !side(arm)).map(arm => memberOf(arm.endpoint)))],
    }];
  });
}

/** 'ping-echo' or 'heartbeat' for an instance whose type carries a Watch, otherwise null. */
export function watchdogMethod(model, instance) {
  return typeOfInstance(model, instance)?.watch?.method ?? null;
}

/** The watchdog's monitoring connector instance in `scope`, or undefined before it watches anything. */
export function monitoringConnector(model, scope, watchdogId) {
  return monitoringConnectors(model, scope).find(item => item.watchdog === watchdogId)?.instance;
}

/** The components the watchdog watches, in attachment order. */
export function watchedComponents(model, scope, watchdogId) {
  return monitoringConnectors(model, scope).find(item => item.watchdog === watchdogId)?.watched ?? [];
}

/** The watchdogs that watch the component. */
export function watchdogsOf(model, scope, componentId) {
  return monitoringConnectors(model, scope).filter(item => item.watched.includes(componentId)).map(item => item.watchdog);
}

/**
 * Null when the watchdog can watch the target, a diagram node `{ kind, record }`, otherwise the sentence that refuses
 * it: assemblies and other cards are refused, and so are the watchdog itself and a component it already watches.
 */
export function watchIssue(model, scope, watchdogId, targetNode) {
  if (targetNode.kind === 'assembly') return refusals.assembly;
  if (targetNode.kind !== 'instance') return refusals.member;
  const id = targetNode.record.id;
  if (id === watchdogId) return refusals.itself;
  if (watchedComponents(model, scope, watchdogId).includes(id)) return `${watchdogId} already watches ${id}.`;
  return null;
}

const newWatchdogLabels = { 'ping-echo': 'New ping/echo watchdog', heartbeat: 'New heartbeat watchdog' };

/**
 * The choices of the field Watch with a watchdog on a component (spec section 6): each watchdog of the scope that can
 * watch it, then a new watchdog of each kind. Each `{ value, label }`; `parseWatchdogChoice` reads the value.
 */
export function watchdogChoices(model, scope, componentId) {
  const component = { kind: 'instance', record: instanceIn(scope, componentId) };
  const existing = scope.instances.filter(item => watchdogMethod(model, item) && !watchIssue(model, scope, item.id, component))
    .map(item => ({ value: `watchdog:${item.id}`, label: item.id }));
  return [...existing, ...Object.entries(newWatchdogLabels).map(([method, label]) => ({ value: `new:${method}`, label }))];
}

/** `{ watchdog }` for an existing watchdog's choice, `{ method }` for a new watchdog of that kind. */
export function parseWatchdogChoice(value) {
  const [kind, name] = value.split(/:(.*)/s);
  if (kind === 'watchdog') return { watchdog: name };
  if (kind === 'new' && name in newWatchdogLabels) return { method: name };
  throw new Error('Choose a watchdog, or a new ping/echo or heartbeat watchdog.');
}

/** `base` when no port of the type has that name, otherwise base2, base3, … */
function freePortName(type, base) {
  const taken = new Set([...type.inputs, ...type.outputs].map(port => port.id));
  let name = base;
  for (let suffix = 2; taken.has(name); suffix += 1) name = `${base}${suffix}`;
  return name;
}

/** Whether this occurrence's port is attached to any connector of the scope. */
function attached(scope, member, port) {
  const endpoint = `${member}.${port}`;
  return (scope.connectorInstances ?? []).some(instance => instance.attachments.some(arm => arm.endpoint === endpoint))
    || scope.connections.some(link => link.from === endpoint || link.to === endpoint);
}

/** A ping input and the echo output its handler answers with, both free on this occurrence; created when none is. */
function pingEchoPorts(scope, type, member) {
  const free = (ports, event) => ports.filter(port => port.event === event && !attached(scope, member, port.id));
  const echoes = new Set(free(type.outputs, monitoringEvents.echo).map(port => port.id));
  for (const ping of free(type.inputs, monitoringEvents.ping)) {
    const answer = type.handlers.find(handler => handler.input === ping.id && handler.outcomes.length === 1
      && handler.outcomes[0].emit.some(output => echoes.has(output)));
    if (answer) return { ping: ping.id, echo: answer.outcomes[0].emit.find(output => echoes.has(output)) };
  }
  const ping = freePortName(type, 'ping');
  type.inputs.push({ id: ping, event: monitoringEvents.ping });
  const echo = freePortName(type, 'echo');
  type.outputs.push({ id: echo, event: monitoringEvents.echo });
  type.handlers.push({ input: ping, outcomes: [{ probability: 1, durationMs: 0, emit: [echo] }] });
  return { ping, echo };
}

/** A heartbeat output with its Heartbeat routine, free on this occurrence; created when none is. */
function heartbeatPort(scope, type, member) {
  const routines = new Set((type.heartbeats ?? []).map(routine => routine.output));
  const existing = type.outputs.find(port => routines.has(port.id) && !attached(scope, member, port.id));
  if (existing) return existing.id;
  const output = freePortName(type, 'heartbeat');
  type.outputs.push({ id: output, event: monitoringEvents.heartbeat });
  (type.heartbeats ??= []).push({ output });
  return output;
}

const roleFor = (type, direction, phase = 'request') => type.roles.find(role => role.direction === direction && phaseOf(role) === phase).id;

/** The Library type of a monitoring kind with the protocol's roles: an existing one, or a new one named after the kind. */
function monitoringType(model, method) {
  const roles = namedConnectorProtocols[method].roles;
  const existing = (model.connectorTypes ?? []).find(type => type.kind === method && !type.elements
    && JSON.stringify(type.roles) === JSON.stringify(roles));
  if (existing) return existing;
  const type = { id: uniqueTypeId(model, method === 'ping-echo' ? 'PingEcho' : 'Heartbeat'), kind: method, roles: structuredClone(roles) };
  (model.connectorTypes ??= []).push(type);
  return type;
}

/** The watchdog's connector, attached at its Watch ports; created when the watchdog has none in this scope. */
function ensureConnector(model, scope, watchdog, watch) {
  const existing = monitoringConnector(model, scope, watchdog.id);
  if (existing) return existing;
  const type = monitoringType(model, watch.method);
  const id = unusedId(type.id[0].toLowerCase() + type.id.slice(1), connectorScopeIds(scope));
  const attachments = watch.method === 'ping-echo'
    ? [{ role: roleFor(type, 'input'), endpoint: `${watchdog.id}.${watch.output}` },
      { role: roleFor(type, 'output', 'reply'), endpoint: `${watchdog.id}.${watch.input}` }]
    : [{ role: roleFor(type, 'output'), endpoint: `${watchdog.id}.${watch.input}` }];
  const instance = { id, type: type.id, attachments };
  (scope.connectorInstances ??= []).push(instance);
  return instance;
}

function sizeMonitoringEvents(model, events) {
  const missing = events.filter(event => model.eventSizes?.[event] === undefined);
  if (missing.length) model.eventSizes = { ...model.eventSizes, ...Object.fromEntries(missing.map(event => [event, monitoringEventBytes])) };
}

function ensureValid(model) {
  const [issue] = validateArchitecture(model);
  if (issue) throw new Error(issue.message);
}

function requireWatchdog(model, scope, watchdogId) {
  const watchdog = instanceIn(scope, watchdogId);
  const watch = typeOfInstance(model, watchdog)?.watch;
  if (!watch) throw new Error(`${watchdogId} is not a watchdog. Choose a ping/echo or heartbeat watchdog.`);
  return { watchdog, watch };
}

/** The diagram node of a member of the scope, as watchIssue reads it. */
function memberNode(scope, id) {
  const instance = instanceIn(scope, id);
  if (instance) return { kind: 'instance', record: instance };
  const occurrence = scope.assemblies?.find(item => item.id === id);
  if (occurrence) return { kind: 'assembly', record: occurrence };
  throw new Error(`Choose a component in this diagram. ${id} is not one.`);
}

/** Let the watchdog watch the component, creating what monitoring needs. Throws the refusal's sentence. */
export function watchComponent(model, scope, watchdogId, componentId) {
  const { watchdog, watch } = requireWatchdog(model, scope, watchdogId);
  const issue = watchIssue(model, scope, watchdogId, memberNode(scope, componentId));
  if (issue) throw new Error(issue);
  const connector = ensureConnector(model, scope, watchdog, watch);
  const type = connectorType(model, connector.type);
  const componentType = typeOfInstance(model, instanceIn(scope, componentId));
  if (watch.method === 'ping-echo') {
    const { ping, echo } = pingEchoPorts(scope, componentType, componentId);
    connector.attachments.push({ role: roleFor(type, 'output'), endpoint: `${componentId}.${ping}` },
      { role: roleFor(type, 'input', 'reply'), endpoint: `${componentId}.${echo}` });
    sizeMonitoringEvents(model, [monitoringEvents.ping, monitoringEvents.echo]);
  } else {
    connector.attachments.push({ role: roleFor(type, 'input'), endpoint: `${componentId}.${heartbeatPort(scope, componentType, componentId)}` });
    sizeMonitoringEvents(model, [monitoringEvents.heartbeat]);
  }
  ensureValid(model);
  return { select: { kind: 'node', id: `instance:${watchdogId}` }, notice: `${watchdogId} now watches ${componentId}.` };
}

/** Remove the component's attachments from the watchdog's connector. Its ports and echo handler stay, as ports do. */
export function unwatchComponent(model, scope, watchdogId, componentId) {
  const connector = monitoringConnector(model, scope, watchdogId);
  if (!connector || !watchedComponents(model, scope, watchdogId).includes(componentId)) {
    throw new Error(`${watchdogId} does not watch ${componentId}.`);
  }
  connector.attachments = connector.attachments.filter(arm => memberOf(arm.endpoint) !== componentId);
  return { select: { kind: 'node', id: `instance:${watchdogId}` }, notice: `${watchdogId} no longer watches ${componentId}.` };
}

const scopesOf = model => [model, ...(model.assemblyLibrary ?? [])];

/** Remove the watchdog's connector with the watchdog, and its Library type once nothing else uses it. */
export function removeWatchdogConnector(model, scope, watchdogId) {
  const connector = monitoringConnector(model, scope, watchdogId);
  if (!connector) return;
  scope.connectorInstances = scope.connectorInstances.filter(item => item !== connector);
  const used = scopesOf(model).some(owner => (owner.connectorInstances ?? []).some(item => item.type === connector.type));
  if (!used) model.connectorTypes = model.connectorTypes.filter(type => type.id !== connector.type);
}

/**
 * Remove one attachment of a monitoring connector as a whole: an attachment of a watched component stops watching it,
 * so no half of a ping and echo pair stays; one of the watchdog's removes the connector. False for any other connector.
 */
export function removeMonitoringAttachment(model, scope, connectorId, index) {
  const found = monitoringConnectors(model, scope).find(item => item.instance.id === connectorId);
  if (!found) return false;
  const member = memberOf(found.instance.attachments[index].endpoint);
  if (member === found.watchdog) removeWatchdogConnector(model, scope, member);
  else unwatchComponent(model, scope, found.watchdog, member);
  return true;
}

/**
 * A connection gesture between a member and a watchdog's Watch port, or one of a monitoring connector's roles, is a
 * watch: it uses that watchdog's monitoring connector whatever New connectors says. Ends are diagram handles
 * `{ item, port }`. Returns the watch edit's result, or null when the gesture is not a watch.
 */
export function watchByConnection(model, scope, from, to) {
  const watchdogAt = ({ item, port }) => {
    if (item.kind === 'instance' && isWatchPort(model, item.record, port.id)) return item.record.id;
    if (item.kind === 'connector-instance') return monitoringConnectors(model, scope).find(found => found.instance.id === item.record.id)?.watchdog;
    return undefined;
  };
  const isMember = ({ item }) => item.kind === 'instance' || item.kind === 'assembly';
  for (const [end, other] of [[from, to], [to, from]]) {
    const watchdog = watchdogAt(end);
    if (watchdog !== undefined && isMember(other)) return watchComponent(model, scope, watchdog, other.item.record.id);
  }
  return null;
}

/** The port of the watchdog's Watch that an endpoint names, so a drag from it is a watch gesture. */
export function isWatchPort(model, instance, port) {
  const watch = typeOfInstance(model, instance)?.watch;
  return Boolean(watch) && [watch.input, watch.output].includes(port);
}

/** The watchdogs, in every authored scope, whose monitoring connector is of the Library type `typeId`, with their Watch. */
export function connectorWatchdogs(model, typeId) {
  return scopesOf(model).flatMap(scope => monitoringConnectors(model, scope)
    .filter(item => item.instance.type === typeId && item.watchdog !== undefined)
    .map(item => ({ id: item.watchdog, watch: typeOfInstance(model, instanceIn(scope, item.watchdog))?.watch }))
    .filter(item => item.watch));
}

/** Whether any occurrence of the component type, in any authored scope, has its port attached to a connector or line. */
export function typePortAttached(model, typeId, port) {
  return scopesOf(model).some(scope => scope.instances.some(item => item.type === typeId && attached(scope, item.id, port)));
}
