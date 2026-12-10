import { eventTypeOrder, validateArchitecture } from './analysis.mjs';
import { diagramHandle } from './diagram-commands.mjs';
import { diagramConnectorRewire } from './diagram-connectors.mjs';
import { diagramScope } from './diagram-projection.mjs';
import { connectorSiblings, routeDestinationWeight, routingAttachmentForOutput } from './diagram-references.mjs';
import { networkIn, networkOut, requireNetworkEndpoint } from './diagram-network.mjs';
import { portMismatch } from './diagram-port-contract.mjs';

const oppositeEnd = { from: 'to', to: 'from' };
const portDirections = { from: 'output', to: 'input' };
const members = new Set(['instance', 'assembly']);

function updateConnection(model, scope, edge, end, address) {
  const link = scope.connections.find(item => item.id === edge.record.id);
  const priorWeight = routeDestinationWeight(model, scope, link);
  link[end] = address;
  if (scope.connections.some(item => item !== link && item.from === link.from && item.to === link.to)) {
    throw new Error('This output already connects to that input.');
  }
  if (link.mode !== 'dispatch' && routingAttachmentForOutput(model, scope, link.from)) {
    throw new Error('A routed output must use dispatch connections.');
  }
  const siblings = connectorSiblings(model, scope, link);
  if (siblings.some(item => item.mode !== link.mode)) throw new Error('The new source output uses a different connection mode.');
  if (link.mode === 'call' && siblings.length) throw new Error('A blocking call can have only one destination.');
  if (link.mode === 'dispatch' && siblings.some(item => item.delayMs !== link.delayMs)) {
    throw new Error('Choose a dispatch output with the same transfer delay.');
  }
  // Copy an inherited weight onto this connection when needed, without changing the shared routing table.
  if (link.weight === undefined && priorWeight !== undefined && priorWeight !== routeDestinationWeight(model, scope, link)) {
    link.weight = priorWeight;
  }
}

function updateBinding(scope, edge, end, address) {
  const boundary = end === 'from' ? scope.outputs : scope.inputs;
  boundary.find(item => item.id === edge.record.id)[end] = address;
}

/** Evaluate replacements for one movable end against the originally authored model. */
export function prepareDiagramReconnection(model, view, graph, id, end) {
  const edge = graph.edges.find(item => item.id === id);
  if (!edge?.rewire?.includes(end)) throw new Error('This connection end is fixed.');
  const fixed = diagramHandle(graph.nodes, edge[oppositeEnd[end]]);
  const source = diagramHandle(graph.nodes, edge.from).address;
  const destination = diagramHandle(graph.nodes, edge.to).address;
  const relation = edge.kind === 'connector-attachment' ? 'attachment' : 'connection';
  const subject = `The ${end === 'from' ? 'source' : 'destination'} of ${relation} ${source} → ${destination}`;
  const order = eventTypeOrder(model);
  return endpoint => {
    const target = diagramHandle(graph.nodes, endpoint);
    const direction = portDirections[end];
    const physical = edge.kind === 'network-link';
    const host = physical ? requireNetworkEndpoint(target, end === 'from' ? networkOut : networkIn) : null;
    if (!physical) {
      const issue = portMismatch(subject, direction, fixed.port.event, target.address, target.port, order);
      if (issue) throw new Error(issue);
      if (!members.has(target.item.kind)) throw new Error(`${subject} needs a component ${direction} port. ${target.address} belongs to ${target.item.label}.`);
    }
    if (physical && host === fixed.item.record.id) throw new Error('A network link must join two different physical hosts.');
    const next = structuredClone(model);
    const scope = diagramScope(next, view);
    if (physical) next.networkLinks.find(item => item.id === edge.record.id)[end] = host;
    else if (edge.kind === 'connection') updateConnection(next, scope, edge, end, target.address);
    else if (edge.kind === 'binding') updateBinding(scope, edge, end, target.address);
    else if (edge.kind === 'connector-attachment') diagramConnectorRewire(next, view, edge, end, target);
    else throw new Error('This connection end cannot move.');
    const [issue] = validateArchitecture(next);
    if (issue) throw new Error(issue.message);
    return { model: next, select: { kind: 'edge', id } };
  };
}
