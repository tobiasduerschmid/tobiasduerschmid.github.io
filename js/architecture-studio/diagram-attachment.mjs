import { eventTypeOrder, validateArchitecture } from './analysis.mjs';
import { diagramAdd, diagramConnect, diagramHandle } from './diagram-commands.mjs';
import { eventsMeet } from './diagram-port-contract.mjs';
import { diagramScope, diagramSnapshot } from './diagram-projection.mjs';
import { isNetworkPort, networkIn, networkOut } from './diagram-network.mjs';

const opposite = direction => direction === 'input' ? 'output' : 'input';
const boundaryTools = new Set(['input', 'output']);
const connectorTool = tool => tool.id.startsWith('connector-type:') || tool.id.startsWith('connector-kind:');
// A catalog connector takes the event type of the first port attached to it, so any event fits its roles.
const adaptsEvent = tool => tool.id.startsWith('connector-kind:');

function placementTools(model, view) {
  const topology = { kind: 'topology', assembly: view.assembly };
  return diagramSnapshot(model, topology).palette.filter(tool => !boundaryTools.has(tool.id) && !connectorTool(tool));
}

const behaviorTools = {
  'input:trigger': ['handler', 'trigger'],
  'input:timer': ['outcome', 'timer'],
  'output:emit': ['outcome', 'emit'],
  'handler:trigger': ['input', 'trigger'],
  'handler:alternative': ['outcome', 'alternative'],
  'outcome:emit': ['output', 'emit'],
  'outcome:timer': ['input', 'timer'],
  'outcome:state': ['state', 'state'],
  'state:state': ['outcome', 'state'],
};

function needsPlacement(view, { item, port }) {
  return (view.kind === 'deployment' && port.direction === 'input' && !isNetworkPort(port.id))
    || (view.kind === 'workload' && item.kind === 'workload');
}

function candidateTools(model, view, graph, anchor) {
  const { item, port } = anchor;
  if (view.kind === 'deployment' && isNetworkPort(port.id)) {
    return graph.palette.filter(tool => tool.id === 'host')
      .map(tool => ({ ...tool, portId: port.id === networkIn ? networkOut : networkIn }));
  }
  if (view.kind === 'deployment' && port.direction === 'output') {
    return graph.palette.map(tool => ({ ...tool, portId: 'allocation' }));
  }
  if (view.kind === 'topology') {
    const member = item.kind === 'instance' || item.kind === 'assembly';
    return graph.palette.filter(tool => {
      if (boundaryTools.has(tool.id)) return member && tool.id === port.direction;
      return member || !connectorTool(tool);
    });
  }
  if (needsPlacement(view, anchor)) return placementTools(model, view);
  if (view.kind !== 'behavior' || view.notation === 'state') return graph.palette;
  const supported = behaviorTools[`${item.kind}:${port.id}`];
  return supported ? graph.palette.filter(tool => tool.id === supported[0]).map(tool => ({ ...tool, portId: supported[1] })) : [];
}

function matchEvent(model, view, anchor, tool, added) {
  if (!anchor.port.event || view.kind !== 'topology') return;
  const scope = diagramScope(model, view);
  const id = added.select.id.split(':')[1];
  if (tool.id === 'component') {
    const instance = scope.instances.find(item => item.id === id);
    const type = model.types.find(item => item.id === instance.type);
    for (const port of [...type.inputs, ...type.outputs]) port.event = anchor.port.event;
  } else if (boundaryTools.has(tool.id)) {
    const boundary = scope[`${tool.id}s`].find(item => item.id === id);
    boundary.event = anchor.port.event;
    boundary[tool.id === 'input' ? 'to' : 'from'] = anchor.address;
  }
}

function prepareCandidate(model, view, anchor, tool) {
  const selection = { kind: 'node', id: anchor.item.id };
  const placement = needsPlacement(view, anchor) ? { kind: 'topology', assembly: view.assembly } : view;
  const added = diagramAdd(model, placement, tool.id, selection, { wireBehavior: false });
  matchEvent(added.model, view, anchor, tool, added);
  const node = diagramSnapshot(added.model, view).nodes.find(candidate => candidate.id === added.select.id);
  const order = eventTypeOrder(added.model);
  const ports = node.ports.filter(port => port.direction === opposite(anchor.port.direction)
    && (!port.event || !anchor.port.event || eventsMeet(order, port.direction, anchor.port.event, port.event) || adaptsEvent(tool))
    && (tool.portId === undefined || tool.portId === port.id));
  return { added, ports };
}

function connectAttachment(view, endpoint, anchor, { added, port }) {
  const created = { node: added.select.id, port: port.id };
  const [from, to] = anchor.port.direction === 'output' ? [endpoint, created] : [created, endpoint];
  const connected = diagramConnect(added.model, view, from, to);
  const [issue] = validateArchitecture(connected.model);
  if (issue) throw new Error(issue.message);
  return { model: connected.model, select: added.select, connection: connected.select, ...(connected.notice && { notice: connected.notice }) };
}

function examineCandidates(model, view, endpoint) {
  const graph = diagramSnapshot(model, view);
  const anchor = diagramHandle(graph.nodes, endpoint);
  const tools = candidateTools(model, view, graph, anchor);
  return { anchor, tools };
}

function proposedChoices(model, view, endpoint, anchor, tool) {
  let prepared;
  try {
    prepared = prepareCandidate(model, view, anchor, tool);
  } catch (error) {
    return [{ toolId: tool.id, label: tool.label, direction: opposite(anchor.port.direction), issue: error.message }];
  }
  const { added, ports } = prepared;
  return ports.map(port => {
    const choice = { toolId: tool.id, label: tool.label, portId: port.id, portLabel: port.label, direction: port.direction, event: port.event };
    try {
      connectAttachment(view, endpoint, anchor, { added, port });
    } catch (error) {
      choice.issue = error.message;
    }
    return choice;
  });
}

/**
 * What a handle offers (`diagramCreationChoices`) with `choices` in place of its own: when none of them can be used,
 * `issue` says why. A page that offers fewer elements narrows the choices with this.
 */
export function withCreationChoices({ anchorLabel, direction, event }, choices) {
  return {
    anchorLabel, direction, event, choices,
    ...(!choices.some(choice => !choice.issue) && { issue: choices[0]?.issue ?? 'No new element can attach to this handle.' }),
  };
}

/** Offer each palette port that can attach to an existing visible endpoint. */
export function diagramCreationChoices(model, view, endpoint) {
  const { anchor, tools } = examineCandidates(model, view, endpoint);
  return withCreationChoices(
    { anchorLabel: `${anchor.port.label} on ${anchor.item.label}`, direction: anchor.port.direction, event: anchor.port.event },
    tools.flatMap(tool => proposedChoices(model, view, endpoint, anchor, tool)),
  );
}

/** Create the new authored element and the typed relationship in one validated draft. */
export function diagramCreateAttached(model, view, endpoint, { toolId, portId }) {
  const { anchor, tools } = examineCandidates(model, view, endpoint);
  const tool = tools.find(candidate => candidate.id === toolId);
  if (!tool) throw new Error('Choose a compatible element from this diagram.');
  const { added, ports } = prepareCandidate(model, view, anchor, tool);
  const port = ports.find(candidate => candidate.id === portId);
  if (!port) throw new Error('Choose a compatible port for the new element.');
  return connectAttachment(view, endpoint, anchor, { added, port });
}
