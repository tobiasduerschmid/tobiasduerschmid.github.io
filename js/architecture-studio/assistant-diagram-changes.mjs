// Compare the same Studio projection on both sides. A removed wire keeps its
// old endpoints, including any port that no longer exists in the candidate.
const nodeCollection = {
  instance: 'instances', type: 'types', host: 'hosts', site: 'sites', workload: 'workloads',
  'connector-type': 'connectorTypes', 'connector-instance': 'connectorInstances', experiment: 'experiment',
};
const edgeCollection = { connection: 'connections', 'site-link': 'siteLinks', 'network-link': 'networkLinks' };

function equal(a, b) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && equal(a[key], b[key]));
}

function changedDefinitions(before, after, collection) {
  const previous = new Map((before?.[collection] ?? []).map(item => [item.id, item]));
  return new Set((after?.[collection] ?? []).filter(item => !equal(previous.get(item.id), item)).map(item => item.id));
}

const indexById = items => new Map((items ?? []).map(item => [item.id, item]));
const mark = (item, change) => change ? { ...item, proposalChange: change } : item;

function mergedPorts(before, after, current) {
  const earlier = indexById(before.ports);
  const later = indexById(after.ports);
  if (current) return (before.ports ?? []).map(port => mark(port,
    !later.has(port.id) ? 'removed' : !equal(port, later.get(port.id)) && 'changed'));
  return [
    ...(after.ports ?? []).map(port => mark(port, !earlier.has(port.id) ? 'added' : !equal(port, earlier.get(port.id)) && 'changed')),
    ...(before.ports ?? []).filter(port => !later.has(port.id)).map(port => mark(port, 'removed')),
  ];
}

function compareNodes(before, after, definitions, current) {
  const earlier = indexById(before?.nodes);
  const later = indexById(after?.nodes);
  const nodes = [];
  for (const [id, previous] of earlier) {
    const proposed = later.get(id);
    if (!proposed) {
      nodes.push(mark(previous, 'removed'));
      continue;
    }
    const shown = current ? previous : proposed;
    const collection = shown.kind === 'connector-instance' ? definitions.connectors : definitions.types;
    const definitionChanged = collection.has(shown.record?.type) || definitions.assemblies.has(shown.record?.definition);
    const changed = definitionChanged || ['record', 'ports', 'tags', 'stereotypes', 'detail', 'label']
      .some(key => !equal(previous[key], proposed[key]));
    nodes.push(changed ? { ...shown, proposalChange: 'changed', ports: mergedPorts(previous, proposed, current) } : shown);
  }
  if (!current) for (const [id, item] of later) if (!earlier.has(id)) nodes.push(mark(item, 'added'));
  return nodes;
}

function compareEdges(before, after, current) {
  const earlier = indexById(before?.edges);
  const later = indexById(after?.edges);
  const edges = [];
  for (const [id, previous] of earlier) {
    const proposed = later.get(id);
    if (!proposed) edges.push(mark(previous, 'removed'));
    else if (!equal(previous.from, proposed.from) || !equal(previous.to, proposed.to)) {
      // Rewiring an existing connector creates two visible routes with distinct IDs.
      edges.push({ ...previous, id: current ? id : 'preview-before:' + id, proposalChange: 'removed' });
      if (!current) edges.push(mark(proposed, 'added'));
    } else {
      const shown = current ? previous : proposed;
      const changed = ['record', 'label', 'tags', 'detail', 'bidirectional'].some(key => !equal(previous[key], proposed[key]));
      edges.push(mark(shown, changed && 'changed'));
    }
  }
  if (!current) for (const [id, item] of later) if (!earlier.has(id)) edges.push(mark(item, 'added'));
  return edges;
}

/** The candidate includes removed elements; the baseline displays only what exists in the current design. */
export function previewDiagram(baselineGraph, candidateGraph, { baseline, candidate, side = 'candidate' }) {
  const current = side === 'baseline';
  const graph = (current ? baselineGraph : candidateGraph) ?? baselineGraph ?? candidateGraph;
  if (!graph) return null;
  const definitions = {
    types: changedDefinitions(baseline, candidate, 'types'),
    connectors: changedDefinitions(baseline, candidate, 'connectorTypes'),
    assemblies: changedDefinitions(baseline, candidate, 'assemblyLibrary'),
  };
  return { ...graph,
    nodes: compareNodes(baselineGraph, candidateGraph, definitions, current),
    edges: compareEdges(baselineGraph, candidateGraph, current),
  };
}

/** Locate a review group in this view; non-spatial settings remain in the review details. */
export function previewTarget(graph, change) {
  if (!graph || !change) return null;
  const matches = (kind, id) => kind === change.kind && id === change.id;
  const node = graph.nodes.find(item => {
    if (item.presentation === 'settings') return false;
    const collection = item.kind === 'assembly' ? (graph.key === 'library' ? 'assemblyLibrary' : 'assemblies') : nodeCollection[item.kind];
    return matches(collection, item.kind === 'experiment' ? null : item.record?.id);
  });
  if (node) return { kind: 'node', id: node.id };
  const edge = graph.edges.find(item => matches(edgeCollection[item.kind], item.record?.id) && !item.id.startsWith('preview-before:'));
  if (edge) return { kind: 'edge', id: edge.id };
  const definitionNode = graph.nodes.find(item => item.proposalChange &&
    (matches(item.kind === 'connector-instance' ? 'connectorTypes' : 'types', item.record?.type) ||
     matches('assemblyLibrary', item.record?.definition)));
  if (definitionNode) return { kind: 'node', id: definitionNode.id };
  const ownsScope = (change.kind === 'types' && graph.key === 'behavior:' + change.id)
    || (change.kind === 'connectorTypes' && graph.key === 'connector:' + change.id)
    || (change.kind === 'assemblyLibrary' && graph.key === 'topology:' + change.id);
  if (ownsScope) {
    for (const [kind, items] of [['node', graph.nodes], ['edge', graph.edges]]) {
      const altered = items.find(item => item.proposalChange && item.presentation !== 'settings');
      if (altered) return { kind, id: altered.id };
    }
  }
  return null;
}
