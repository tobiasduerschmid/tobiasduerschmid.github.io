import { connectorAttachmentEdge, connectorInstanceNode } from './diagram-connectors.mjs';
import { connectorView, elementNodeId } from './diagram-connector-view.mjs';
import { elementSlots, slotOf } from './connector-composition.mjs';
import { elementRules } from './analysis.mjs';
import { networkIn, networkLinkId, networkOut, siteLinkEdgeId, siteLinkOut, siteNodeId } from './diagram-network.mjs';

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

// A rule about the element list as a whole concerns one element: the one that waits, distributes, or must go.
const listRuleSlots = new Map([
  [elementRules.bufferForWaiting, () => 'deliver'],
  [elementRules.readyForSharedWaiting, () => 'distribute'],
  [elementRules.directOnly, slots => (slots.includes('join') ? 'join' : 'reply')],
  [elementRules.joinOrReply, () => 'reply'],
  [elementRules.replyNeedsCallRoles, () => 'reply'],
]);

/** The element slot (`elementSlots` entry) a connector type's element issue concerns, or undefined for a missing one. */
function concernedSlot(issue, elements, index) {
  const present = elements.map(element => element && slotOf(element));
  const slot = index !== undefined ? present[Number(index)] : listRuleSlots.get(issue.message)?.(present);
  return present.includes(slot) ? elementSlots.find(candidate => candidate.slot === slot) : undefined;
}

/** Resolve a validator's authored path against the document that caused it, before the index can move. */
function sourceLocation(model, issue) {
  const nested = /^assemblyLibrary\[(\d+)\](?:\.|$)/.exec(issue.path);
  const scope = nested ? model.assemblyLibrary?.[Number(nested[1])] : model;
  if (!scope) return {};
  const path = nested ? issue.path.slice(nested[0].length) : issue.path;
  const view = nested ? { ...topology, assembly: scope.id } : topology;
  const match = /^(\w+)(?:\[(\d+)\])?(?:\.(\w+))?(?:\[(\d+)\])?(?:\.(\w+))?/.exec(path);
  if (!match) return {};
  const [, collection, index, field, child, childField] = match;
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
      if (!arm) return target(`Connector ${item.id}`, node(view, connectorInstanceNode(item.id), issue.connectorRole),
        issue.connectorRole ? `Show ${issue.connectorRole} role` : 'Show connector');
      return target(`${item.id}.${arm.role} · ${arm.endpoint}`, edge(view, connectorAttachmentEdge(item.id, Number(child))),
        'Show attachment', [node(view, connectorInstanceNode(item.id), arm.role), member(scope, view, arm.endpoint)]);
    }
    case 'workloads': {
      if (field === 'observations' && item.observations?.[Number(child)]) {
        const { output } = item.observations[Number(child)];
        return target(`Workload ${item.id} · milestone ${Number(child) + 1}`,
          { ...node(workload, `workload:${item.id}`), milestone: { index: Number(child), field: childField } },
          'Show output milestone', [member(model, workload, output)]);
      }
      if (field === 'assertions' && item.assertions?.[Number(child)]) {
        const { output } = item.assertions[Number(child)];
        return target(`Workload ${item.id} · ${output}`, edge(workload, `workload-assertion:${item.id}:${child}`),
          'Show output assertion', [member(model, workload, output)]);
      }
      return target(`Workload ${item.id}`, field === 'target' ? edge(workload, `workload-target:${item.id}`) : node(workload, `workload:${item.id}`),
        'Show workload', field === 'target' ? [member(scope, workload, item.target), member(scope, topology, item.target)] : []);
    }
    case 'hosts': return target(`Device ${item.id}`, node(deployment, `host:${item.id}`), 'Show device');
    case 'networkLinks': return target(`${item.from} → ${item.to}`, edge(deployment, networkLinkId(item.id)), 'Show device link');
    case 'sites': return target(`Site ${item.id}`, node(deployment, siteNodeId(item.id)), 'Show site');
    case 'siteLinks': return target(`${item.from} ↔ ${item.to}`, edge(deployment, siteLinkEdgeId(item.id)), 'Show site link');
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
    case 'connectorTypes': {
      if (field !== 'elements' || !Array.isArray(item.elements)) {
        return target(`Connector type ${item.id}`, node({ kind: 'library' }, `connector-type:${item.id}`), 'Show connector type');
      }
      // A problem in the element list points to the card of the element it concerns in the type's connector view.
      const slot = concernedSlot(issue, item.elements, child);
      const view = connectorView(item.id);
      return slot ? target(`Connector type ${item.id} · ${slot.label}`, node(view, elementNodeId(slot.slot)), 'Show element')
        : target(`Connector type ${item.id}`, { view }, 'Open connector');
    }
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
export function diagramProblems(model, issues, idPrefix = 'studio-problem') {
  return issues.map((issue, index) => {
    const origin = sourceLocation(model, issue);
    const targets = [origin.location, ...(origin.related ?? [])];
    const actions = origin.location ? [{ label: origin.label, target: origin.location }] : [];
    // A port that lacks a rule, or whose rules a type cannot choose between, opens its type's rules with the port selected.
    const rules = issue.missingHandler ?? issue.missingRule ?? issue.ambiguousRule;
    if (rules) {
      const locations = handlerLocations(model, rules);
      targets.push(...locations);
      actions.unshift({ label: `Open ${rules.typeId} behavior`, target: locations.at(-1) });
    }
    if (issue.networkRoute) {
      const { fromHost, toHost } = issue.networkRoute;
      const from = node(deployment, `host:${fromHost}`, networkOut);
      targets.push(from, node(deployment, `host:${toHost}`, networkIn));
      actions.unshift({ label: 'Show in Deployment', target: from });
    }
    if (issue.networkSites) {
      const { from, to } = issue.networkSites;
      const source = node(deployment, siteNodeId(from), siteLinkOut);
      targets.push(source, node(deployment, siteNodeId(to)));
      actions.unshift({ label: 'Show in Deployment', target: source });
    }
    const title = origin.title ?? (issue.networkSites && `Sites ${issue.networkSites.from} and ${issue.networkSites.to}`);
    return { id: `${idPrefix}-${index + 1}`, title, message: issue.message,
      actions, targets: targets.filter(Boolean) };
  });
}

function subscriptionIssues(model, connectors) {
  const classes = new Set(model.workloads.map(workload => workload.requestClass));
  const unused = new Map();
  for (const connector of connectors) {
    if (connector.kind !== 'publish-subscribe') continue;
    for (const { path, match } of connector.attachments) {
      if (match === undefined || classes.has(match) || unused.has(path)) continue;
      unused.set(path, { path: `${path}.match`,
        message: `No configured workload uses “${match}”. This subscription will receive no events from these workloads. Check Match request class or add a workload with that class.` });
    }
  }
  return [...unused.values()];
}

const namedConnectorPrefix = 'connector-instance:';

/** Locate the editable receiver attachment of a recorded handoff in its authored scope. */
export function recordedConnection(model, inspection, { connection, to, kind }) {
  if (!connection || !to) return undefined;
  let path;
  if (connection.startsWith(namedConnectorPrefix)) {
    const reference = connection.slice(namedConnectorPrefix.length);
    const connector = inspection.namedConnectors?.find(item => item.reference === reference);
    const phase = kind === 'return' ? 'reply' : kind === 'call' ? 'request' : undefined;
    const bindings = connector?.attachments.filter(arm =>
      arm.direction === 'output' && arm.endpoint === to && (phase === undefined || arm.phase === phase));
    if (bindings?.length === 1) path = bindings[0].path;
  } else {
    path = inspection.assemblySourceMap.connections[connection]?.path;
  }
  if (path) return sourceLocation(model, { path }).location;
}

function sampledHandoff(model, inspection, { participants }, sample) {
  for (let index = sample.messages.length - 1; index >= 0; index -= 1) {
    const message = sample.messages[index];
    const target = recordedConnection(model, inspection, message);
    if (!target) continue;
    const [id, port] = message.to.split('.');
    const address = `${participants[id]?.reference ?? id}.${port}`;
    const connector = message.connection.startsWith(namedConnectorPrefix);
    return {
      action: { label: connector ? 'Show recorded attachment' : 'Show recorded connection', target },
      sentence: ` Sample ${sample.request} (replication ${sample.replication}) reached ${address} through this ${connector ? 'attachment' : 'connection'}.`,
    };
  }
}

/** Report modeled reasons for missing output without treating successful experiment execution as an error. */
export function runAdvisories(model, inspection, { unreachableOutputs = [], executionSequences }) {
  const issues = subscriptionIssues(model, inspection.namedConnectors ?? []);
  const observations = [];
  const handoff = sample => sampledHandoff(model, inspection, executionSequences, sample);
  const samples = executionSequences?.samples ?? [];
  for (const { workloadId, milestoneId } of unreachableOutputs) {
    const index = model.workloads.findIndex(workload => workload.id === workloadId);
    if (index < 0) continue;
    const workload = model.workloads[index];
    const milestones = workload.observations ?? [];
    const milestoneIndex = milestones.findIndex(milestone => milestone.id === milestoneId);
    const output = milestones[milestoneIndex]?.output ?? workload.completion;
    const field = milestoneIndex < 0 ? 'completion' : `observations[${milestoneIndex}].output`;
    const controls = milestoneIndex < 0 ? 'the Arrives at and Completes at fields' : 'the observed output in this milestone';
    const arrivals = samples.filter(sample => sample.workloadId === workloadId);
    const evidence = arrivals.reduce((found, sample) => found ?? handoff(sample), undefined);
    observations.push({
      path: `workloads[${index}].${field}`, evidence,
      message: `No modeled path carries this workload from ${workload.target} to ${output}, even with every device up.${evidence?.sentence ?? ''} Check ${controls}, the intervening connections, and any subscription filters.`,
    });
  }
  for (const [index, workload] of model.workloads.entries()) {
    for (const [assertionIndex, assertion] of (workload.assertions ?? []).entries()) {
      const sample = samples.find(item => item.workloadId === workload.id && item.failedAssertions?.some(result => result.index === assertionIndex));
      if (!sample) continue;
      const { observed } = sample.failedAssertions.find(result => result.index === assertionIndex);
      const evidence = handoff(sample);
      if (evidence) observations.push({
        path: `workloads[${index}].assertions[${assertionIndex}].output`, evidence,
        message: `The output assertion for ${assertion.output} expected ${assertion.count} and observed ${observed} in this sample.${evidence.sentence} Check the assertion and follow the recorded path.`,
      });
    }
  }
  return diagramProblems(model, [...issues, ...observations], 'studio-run-advisory').map((problem, index) => {
    const evidence = observations[index - issues.length]?.evidence;
    return evidence ? { ...problem, actions: [evidence.action, ...problem.actions] } : problem;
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
