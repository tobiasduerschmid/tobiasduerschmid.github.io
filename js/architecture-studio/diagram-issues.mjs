import { connectorAttachmentEdge, connectorInstanceNode } from './diagram-connectors.mjs';
import { networkIn, networkLinkId, networkOut } from './diagram-network.mjs';

const topology = { kind: 'topology' };
const deployment = { kind: 'deployment' };
const workload = { kind: 'workload' };
const node = (view, id, port) => ({ view, kind: 'node', id, port });
const edge = (view, id) => ({ view, kind: 'edge', id });

function member(scope, view, address) {
  const [id, port] = (address ?? '').split('.');
  const kind = scope.instances?.some(item => item.id === id) ? 'instance'
    : scope.assemblies?.some(item => item.id === id) ? 'assembly' : null;
  return kind ? node(view, `${kind}:${id}`, port) : undefined;
}

/** Resolve a validator's authored path against the document that caused it, before the index can move. */
function sourceLocation(model, issue) {
  const nested = /^assemblyLibrary\[(\d+)\](?:\.|$)/.exec(issue.path);
  const scope = nested ? model.assemblyLibrary?.[Number(nested[1])] : model;
  if (!scope) return {};
  const path = nested ? issue.path.slice(nested[0].length) : issue.path;
  const view = nested ? { ...topology, assembly: scope.id } : topology;
  const match = /^(\w+)(?:\[(\d+)\])?(?:\.(\w+))?(?:\[(\d+)\])?/.exec(path);
  if (!match) return {};
  const [, collection, index, field, child] = match;
  const item = scope[collection]?.[Number(index)];
  const target = (title, location, label, related = []) => ({ title, location, label, related });
  if (collection === 'experiment') return target('Experiment settings', node(workload, 'experiment:settings'), 'Show experiment');
  if (collection === 'workloads' && !item) return target('Workloads', { view: workload }, 'Open Workloads');
  if (!item) return {};
  switch (collection) {
    case 'connections':
      return target(`${item.from} → ${item.to}`, edge(view, `connection:${item.id}`), 'Show connection',
        field === 'to' || field === 'from' ? [member(scope, view, item[field])] : []);
    case 'connectorInstances': {
      const arm = item.attachments?.[Number(child)];
      if (!arm) return target(`Connector ${item.id}`, node(view, connectorInstanceNode(item.id)), 'Show connector');
      return target(`${item.id}.${arm.role} · ${arm.endpoint}`, edge(view, connectorAttachmentEdge(item.id, Number(child))),
        'Show attachment', [node(view, connectorInstanceNode(item.id), arm.role), member(scope, view, arm.endpoint)]);
    }
    case 'workloads':
      return target(`Workload ${item.id}`, field === 'target' ? edge(workload, `workload-target:${item.id}`) : node(workload, `workload:${item.id}`),
        'Show workload', field === 'target' ? [member(scope, workload, item.target), member(scope, topology, item.target)] : []);
    case 'hosts': return target(`Device ${item.id}`, node(deployment, `host:${item.id}`), 'Show device');
    case 'networkLinks': return target(`${item.from} → ${item.to}`, edge(deployment, networkLinkId(item.id)), 'Show device link');
    case 'instances':
    case 'assemblies': return target(`Component ${item.id}`, member(scope, view, item.id), 'Show component');
    case 'types': {
      const behavior = { kind: 'behavior', typeId: item.id };
      const part = item[field]?.[Number(child)];
      if (part && ['inputs', 'outputs'].includes(field)) return target(`${item.id}.${part.id}`,
        node(behavior, `${field === 'inputs' ? 'input' : 'output'}:${part.id}`), 'Show port');
      if (part && field === 'handlers') return target(`${item.id} behavior for ${part.input}`, node(behavior, `handler:${child}`), 'Show handler');
      return target(`Component type ${item.id}`, node({ kind: 'library' }, `type:${item.id}`), 'Show type');
    }
    case 'connectorTypes': return target(`Connector type ${item.id}`, node({ kind: 'library' }, `connector-type:${item.id}`), 'Show connector type');
    default: return { title: item.id };
  }
}

function handlerLocations(model, { endpoint, typeId, portId }) {
  const parts = endpoint.split('/');
  const address = parts.pop();
  let scope = model;
  let view = topology;
  const locations = [];
  for (const id of parts) {
    const occurrence = scope.assemblies?.find(item => item.id === id);
    scope = model.assemblyLibrary?.find(item => item.id === occurrence?.definition);
    if (!scope) break;
    locations.push(node(view, `assembly:${id}`));
    view = { ...topology, assembly: scope.id };
  }
  if (scope) locations.push(member(scope, view, address));
  return [...locations, node({ kind: 'library' }, `type:${typeId}`), node({ kind: 'behavior', typeId }, `input:${portId}`)];
}

/** Every marker and navigation action refers to the same issue text and stable diagram identities. */
export function diagramProblems(model, issues) {
  return issues.map((issue, index) => {
    const origin = sourceLocation(model, issue);
    const targets = [origin.location, ...(origin.related ?? [])];
    const actions = origin.location ? [{ label: origin.label, target: origin.location }] : [];
    if (issue.missingHandler) {
      const locations = handlerLocations(model, issue.missingHandler);
      targets.push(...locations);
      actions.push({ label: `Open ${issue.missingHandler.typeId} behavior`, target: locations.at(-1) });
    }
    if (issue.networkRoute) {
      const { fromHost, toHost } = issue.networkRoute;
      const from = node(deployment, `host:${fromHost}`, networkOut);
      targets.push(from, node(deployment, `host:${toHost}`, networkIn));
      actions.unshift({ label: 'Show in Deployment', target: from });
    }
    return { id: `studio-problem-${index + 1}`, title: origin.title, message: issue.message,
      actions, targets: targets.filter(Boolean) };
  });
}

export function marksForView(problems, view) {
  const marks = new Map();
  for (const problem of problems) {
    const add = key => {
      if (!marks.has(key)) marks.set(key, new Set());
      marks.get(key).add(problem.id);
    };
    for (const target of problem.targets) {
      if (target.view.kind !== view.kind || target.view.assembly !== view.assembly ||
        target.view.typeId !== view.typeId || view.notation === 'state' || !target.id) continue;
      add(target.id);
      if (target.port) add(JSON.stringify([target.id, target.port]));
    }
  }
  return marks;
}
